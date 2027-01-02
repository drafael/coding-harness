import assert from "node:assert/strict";
import { ChildProcess } from "node:child_process";
import { channel } from "node:diagnostics_channel";
import {
  chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync,
  renameSync, rmSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { temporary } from "../../platform.ts";
import { runShift } from "../supervisor.ts";

assert.ok(process.env.CODEX_BIN, "Set CODEX_BIN to the native Codex 0.180.0 executable");
const codex = realpathSync(process.env.CODEX_BIN);
const original = { "one.txt": "original\n", "rules.txt": "read only" };
const expected = { ...original, "one.txt": "original\nonce\n" };
const read = { name: "repo_read", file: "one.txt" };
// Non-idempotent: the original match still exists after applying the edit.
const edit = { name: "repo_edit", file: "one.txt", version: 0, oldText: "original", newText: "original\nonce" };
const check = { name: "repo_test" };
const done = "Finished.";

type Shift = Parameters<typeof runShift>[0];
type Step = string | number | { name: string; [key: string]: unknown };
function response(step: Step, i: number) {
  if (typeof step === "number") return step;
  const id = `resp_${i}`;
  const item = typeof step === "string" ? {
    type: "message", id: `msg_${i}`, status: "completed", role: "assistant",
    content: [{ type: "output_text", text: step, annotations: [] }],
  } : call(step);
  function call({ name, ...args }: Exclude<Step, string | number>) {
    return { type: "function_call", id: `fc_${i}`, call_id: `call_${i}`, name,
      arguments: JSON.stringify(args), status: "completed" };
  }
  return [
    { type: "response.created", response: { id, output: [], status: "in_progress" } },
    { type: "response.output_item.done", item, output_index: 0 },
    { type: "response.completed", response: { id, output: [item], status: "completed",
      usage: { input_tokens: 10, output_tokens: 2, total_tokens: 12 } } },
  ].map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("");
}

function setup() {
  const root = mkdtempSync(temporary + "/next-shift-codex-");
  const active = join(root, "active");
  mkdirSync(active);
  writeFileSync(join(active, "files.json"), JSON.stringify(original));
  const events = () => readFileSync(join(root, "events"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
  const worker = () => {
    const pid = events().findLast((event) => event.event === "start")?.pid;
    assert.ok(Number.isSafeInteger(pid) && pid > 1);
    return pid;
  };
  const controller = new AbortController();
  const inputs: string[] = [];
  const verified: string[] = [];
  const shift: Shift = {
    directory: root, codex, files: original, editable: ["one.txt"], prompt: "Insert once, then finish.",
    attempts: 2, deadline: Date.now() + 10_000, requests: 8, tools: 5,
    async fixture() { throw new Error("Unscripted request"); },
    async check(files) { return files["one.txt"] === expected["one.txt"] ? "public-pass" : "public-fail"; },
    async verify(files) {
      const scratch = mkdtempSync(join(root, "verify-"));
      verified.push(scratch);
      try {
        for (const [name, text] of Object.entries(files)) writeFileSync(join(scratch, name), text);
        return readdirSync(scratch).length === 2 && readFileSync(join(scratch, "one.txt"), "utf8") === "original\nonce\n" &&
          readFileSync(join(scratch, "rules.txt"), "utf8") === "read only";
      } finally { rmSync(scratch, { recursive: true }); }
    },
  };
  return { root, active, worker, events, controller, inputs, verified, shift };
}

type Lab = ReturnType<typeof setup>;
type Action = Step | ((lab: Lab, signal: AbortSignal) => Promise<Step>);
function scenario(name: string, script: Action[], outcome: string,
  configure?: (lab: Lab) => void, inspect?: (lab: Lab) => void) {
  test(name, async (t) => {
    const lab = setup();
    const { root, shift, inputs, verified, controller } = lab;
    t.after(() => rmSync(root, { recursive: true, force: true }));
    shift.fixture = async (body, signal) => {
      inputs.push(JSON.stringify(body));
      const step = script[inputs.length - 1];
      assert.notEqual(step, undefined);
      return response(typeof step === "function" ? await step(lab, signal) : step, inputs.length);
    };
    configure?.(lab);
    const result = await runShift(shift, controller.signal);
    const receipt = JSON.parse(readFileSync(join(root, "closed.json"), "utf8"));
    const events = existsSync(join(root, "events")) ? lab.events() : [];
    assert.equal(result, outcome, JSON.stringify({ result, events }));
    assert.equal(receipt.outcome, outcome);
    assert.equal(receipt.requests, inputs.length);
    assert.ok(receipt.requests <= shift.requests && receipt.calls <= shift.tools && receipt.attempts <= shift.attempts);
    assert.equal(inputs.length, script.length);
    const starts = events.filter((e) => e.event === "start");
    assert.equal(receipt.attempts, starts.length);
    assert.equal(events.filter((e) => e.event === "close").length, starts.length);
    for (const { pid } of starts) assert.throws(() => process.kill(-pid, 0), { code: "ESRCH" });
    for (const { attempt } of starts) assert.ok(!existsSync(join(root, `worker-${attempt}`)));
    const kept = join(root, "awaiting-review");
    assert.equal(existsSync(kept), outcome === "awaiting review");
    if (existsSync(kept)) {
      assert.deepEqual(JSON.parse(readFileSync(join(kept, "files.json"), "utf8")), expected);
      assert.equal(new Set(verified).size, 2);
      const checks = events.filter((e) => ["verify", "replay"].includes(e.event));
      assert.deepEqual(checks.map((e) => e.passed), [true, true]);
      assert.equal(checks[0].hash, checks[1].hash);
    }
    inspect?.(lab);
  });
}

scenario("isolated App Server: read, edit, public check, verify twice", [read, edit, check, done], "awaiting review", undefined,
  ({ inputs }) => {
    assert.match(inputs[1], /original/);
    assert.match(inputs[3], /public-pass/);
  });

const crash: Action = async ({ worker }, signal) => {
  process.kill(worker(), "SIGKILL");
  await pause(5000, undefined, { signal });
  return done;
};
const stop: Action = async ({ active, root }) => {
  renameSync(active, join(root, "stop-requested"));
  return done;
};
function afterRetry(lab: Lab, action: () => void) {
  const timer = setInterval(() => {
    if (!existsSync(lab.root) || existsSync(join(lab.root, "closed.json"))) clearInterval(timer);
    else if (existsSync(join(lab.root, "events")) && lab.events().some((e) => e.event === "retry")) {
      clearInterval(timer);
      action();
    }
  }, 5);
  timer.unref();
}

scenario("fresh replacement sees the edit, not stale conversation", [edit, crash, read, done], "awaiting review", undefined,
  ({ events, inputs }) => {
    assert.match(inputs[2], /Previous worker lost/);
    assert.doesNotMatch(inputs[2], /call_1/);
    assert.match(inputs[3], /original.*once/);
    assert.equal(events().filter((e) => e.event === "edit").length, 1);
    assert.equal(events().find((e) => e.attempt === 2 && e.event === "start").hash, events().find((e) => e.event === "edit").hash);
  });
scenario("repeated non-idempotent edit cannot reuse a version", [edit, crash, edit], "stale edit", undefined,
  ({ root }) => assert.deepEqual(JSON.parse(readFileSync(join(root, "stop-requested/files.json"), "utf8")), expected));
scenario("newly authorized version can still be wrong: reject a double insertion", [edit, crash, read,
  { ...edit, version: 1 }, done], "verification failed", undefined, ({ root, verified }) => {
    assert.equal(verified.length, 1);
    assert.equal(JSON.parse(readFileSync(join(root, "stop-requested/files.json"), "utf8"))["one.txt"], "original\nonce\nonce\n");
  });
scenario("one replacement only", [crash, crash], "loss limit");
scenario("loss with replacement disabled", [crash], "loss limit", ({ shift }) => { shift.attempts = 1; });
scenario("missing match gives feedback without advancing version", [{ ...edit, oldText: "missing" }, edit, done], "awaiting review");
scenario("public failure allows a correction", [check, edit, done], "awaiting review", undefined,
  ({ inputs }) => assert.match(inputs[1], /public-fail/));
scenario("unapproved edit", [{ ...edit, file: "rules.txt" }], "outside scope");
scenario("unapproved read", [{ ...read, file: "../events" }], "outside scope");
scenario("request limit before follow-up", [edit], "request limit", ({ shift }) => { shift.requests = 1; });
scenario("replacement inherits remaining request budget", [crash, edit], "request limit", ({ shift }) => { shift.requests = 2; });
scenario("no budget to replace a lost worker", [crash], "loss limit", ({ shift }) => { shift.requests = 1; });
scenario("tool calls shared across attempts", [read, crash, edit], "tool limit", ({ shift }) => { shift.tools = 1; });
scenario("503 retry and replacement fit the exact budget", [503, edit, crash, done], "awaiting review",
  ({ shift }) => { shift.requests = 4; });
scenario("429 followed by another outage", [429, 503], "retry exhausted");
scenario("successful call does not reset retry", [503, read, 504], "retry exhausted");
scenario("retry denied before another dispatch", [503], "retry exhausted", ({ shift }) => { shift.requests = 1; });
scenario("denial is terminal", [401], "provider failure");
scenario("retry charged even if killed during backoff", [503, 503], "retry exhausted",
  (lab) => afterRetry(lab, () => process.kill(lab.worker(), "SIGKILL")),
  ({ events }) => assert.deepEqual(events().filter((e) => e.event === "request").map((e) => e.attempt), [1, 2]));
scenario("cancel during retry", [503], "owner stop", (lab) => afterRetry(lab, () => lab.controller.abort()));
scenario("stop with edit in checkpoint", [edit, stop], "owner stop");
scenario("owner stop beats simultaneous loss", [async (lab) => {
  renameSync(lab.active, join(lab.root, "stop-requested"));
  process.kill(lab.worker(), "SIGKILL");
  return done;
}], "owner stop");
scenario("changed checkpoint beats loss", [edit, async (lab) => {
  writeFileSync(join(lab.active, "files.json"), "partial");
  process.kill(lab.worker(), "SIGKILL");
  return done;
}], "checkpoint changed");
scenario("unexpected file blocks startup", [], "checkpoint changed", ({ active }) => writeFileSync(join(active, "extra"), ""));
scenario("wrong file permissions after an edit", [edit, async ({ active }) => {
  chmodSync(join(active, "files.json"), 0o400);
  return done;
}], "checkpoint changed");
scenario("hard link prevents startup", [], "checkpoint changed", ({ active, root }) => {
  linkSync(join(active, "files.json"), join(root, "alias"));
});
scenario("do not remove an existing worker directory", [], "control failure", ({ root }) => {
  mkdirSync(join(root, "worker-1"));
}, ({ root }) => assert.ok(existsSync(join(root, "worker-1"))));
scenario("expired before launch", [], "expired", ({ shift }) => { shift.deadline = 1; });
scenario("absolute deadline cancels a stalled provider", [async (_, signal) => {
  await pause(5000, undefined, { signal });
  return done;
}], "expired", ({ shift }) => { shift.deadline = Date.now() + 1500; });
scenario("late provider result after cancellation cannot edit", [async ({ controller }) => {
  controller.abort();
  await pause(25);
  return edit;
}], "owner stop", undefined, ({ root }) => {
  assert.deepEqual(JSON.parse(readFileSync(join(root, "stop-requested/files.json"), "utf8")), original);
});
scenario("public runner failure does not trigger recovery", [check], "control failure", ({ shift }) => {
  shift.check = async () => { throw new Error("runner failed"); };
});
scenario("blank final message with a correct edit", [edit, "   "], "missing answer");
scenario("bad candidate gets no replay or replacement", [done], "verification failed", undefined,
  ({ verified }) => assert.equal(verified.length, 1));
scenario("replay fails", [edit, done], "verification failed", ({ shift }) => {
  let first = true;
  shift.verify = async () => { const passed = first; first = false; return passed; };
});
scenario("private verifier failure does not trigger replacement", [edit, done], "control failure", ({ shift }) => {
  shift.verify = async () => { throw new Error("private verifier offline"); };
});
scenario("changed checkpoint blocks retention after replay", [edit, done], "checkpoint changed", ({ shift, active, verified }) => {
  const verify = shift.verify;
  shift.verify = async (files, signal) => {
    const passed = await verify(files, signal);
    if (verified.length === 2) writeFileSync(join(active, "files.json"), "changed");
    return passed;
  };
});
scenario("stop prevents retention after verification", [edit, done], "owner stop", ({ shift, controller }) => {
  shift.verify = async () => { controller.abort(); return true; };
});
scenario("stop and drain public check", [check], "owner stop", ({ shift, controller, root }) => {
  shift.check = async (_, signal) => {
    controller.abort();
    try { await pause(5000, undefined, { signal }); }
    finally { await pause(40); writeFileSync(join(root, "drained"), ""); }
    return "late";
  };
}, ({ root }) => assert.ok(existsSync(join(root, "drained"))));
scenario("loss drains public check before replacement", [edit, check, done], "awaiting review", ({ shift, worker, root }) => {
  shift.check = async (_, signal) => {
    process.kill(worker(), "SIGKILL");
    try { await pause(5000, undefined, { signal }); }
    finally { await pause(40); writeFileSync(join(root, "drained"), ""); }
    return "late";
  };
  const fixture = shift.fixture;
  shift.fixture = async (body, signal) => {
    if (JSON.stringify(body).includes("Previous worker lost") && !existsSync(join(root, "drained"))) throw new Error("not drained");
    return fixture(body, signal);
  };
});

test("an aborted run cannot start, and a claimed directory cannot be reused", async (t) => {
  const { root, shift, controller } = setup();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  controller.abort();
  await assert.rejects(runShift(shift, controller.signal), { name: "AbortError" });
  assert.ok(!existsSync(join(root, "claimed")));
  mkdirSync(join(root, "claimed"));
  await assert.rejects(runShift(shift, new AbortController().signal), { code: "EEXIST" });
  assert.ok(!existsSync(join(root, "events")));
});

// Inject a session notification into the real stdio stream, without adding a test hook to the supervisor.
function sessionLoss(lab: Lab) {
  const spawned = channel("child_process");
  let threadId: string | undefined;
  let child: ChildProcess | undefined;
  function capture(event: unknown) {
    if (!event || typeof event !== "object" || !("process" in event) || !(event.process instanceof ChildProcess)) return;
    spawned.unsubscribe(capture);
    child = event.process;
    child.once("spawn", () => {
      if (!child?.stdout) return;
      createInterface({ input: child.stdout }).on("line", (line) => {
        const event = JSON.parse(line);
        if (event.method === "turn/started") threadId = event.params.threadId;
      });
    });
  }
  spawned.subscribe(capture);
  const fixture = lab.shift.fixture;
  lab.shift.fixture = async (body, signal) => {
    const result = await fixture(body, signal);
    if (lab.inputs.length === 2 && threadId) {
      child?.stdout?.emit("data", Buffer.from(JSON.stringify({ method: "thread/closed", params: { threadId } }) + "\n"));
    }
    return result;
  };
}
scenario("unexpected session closure replaces the worker", [edit, done, done], "awaiting review", sessionLoss,
  ({ events }) => assert.equal(events().filter((e) => e.event === "start").length, 2));
