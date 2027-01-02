import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync,
  renameSync, rmSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { temporary } from "../../platform.ts";
import { runShift } from "../supervisor.ts";

assert.ok(process.env.OPENCODE_BIN, "Set OPENCODE_BIN to the native OpenCode 2.6.7 executable");
const opencode = realpathSync(process.env.OPENCODE_BIN);
const files = { "one.txt": "original\n", "rules.txt": "read only" };
const proposal = (version: number, content: string) => JSON.stringify({ version, changes: { "one.txt": content } });
const good = proposal(0, "original\nonce\n");
const initial = proposal(0, "incomplete\n");
const fixed = proposal(1, "original\nonce\n");
const success = "awaiting review";
type Shift = Parameters<typeof runShift>[0];

function setup() {
  const root = mkdtempSync(temporary + "/next-shift-opencode-");
  const active = join(root, "active");
  mkdirSync(active);
  writeFileSync(join(active, "files.json"), JSON.stringify(files));
  const events = () => existsSync(join(root, "events"))
    ? readFileSync(join(root, "events"), "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [];
  const pid = () => {
    const value = events().findLast((e) => e.event === "start")?.pid;
    assert.ok(Number.isSafeInteger(value) && value > 1);
    return value;
  };
  const controller = new AbortController();
  const inputs: string[] = [];
  const checks: string[] = [];
  const shift: Shift = {
    directory: root, opencode, prompt: "Add one line.", editable: ["one.txt"], files,
    deadline: Date.now() + 15_000, attempts: 2, requests: 5,
    async fixture() { throw new Error("Unscripted response"); },
    async check(candidate) { return candidate["one.txt"] === "incomplete\n" ? "public-failure" : ""; },
    async verify(candidate) {
      const scratch = mkdtempSync(join(root, "verify-"));
      checks.push(scratch);
      try {
        for (const [file, text] of Object.entries(candidate)) writeFileSync(join(scratch, file), text);
        return readdirSync(scratch).length === 2 && readFileSync(join(scratch, "one.txt"), "utf8") === "original\nonce\n" &&
          readFileSync(join(scratch, "rules.txt"), "utf8") === "read only";
      } finally { rmSync(scratch, { recursive: true }); }
    },
  };
  return { root, active, pid, events, inputs, controller, shift, checks };
}

type Lab = ReturnType<typeof setup>;
type Step = number | string | ((lab: Lab, signal: AbortSignal) => Promise<number | string>);
function scenario(name: string, steps: Step[], outcome: string,
  configure?: (lab: Lab) => void, inspect?: (lab: Lab) => void) {
  test(name, async (t) => {
    const lab = setup();
    const { root, controller, inputs, checks, shift } = lab;
    t.after(() => rmSync(root, { recursive: true, force: true }));
    shift.fixture = async (body, signal) => {
      const step = steps[inputs.length];
      inputs.push(JSON.stringify(body));
      assert.notEqual(step, undefined);
      return typeof step === "function" ? step(lab, signal) : step;
    };
    configure?.(lab);
    const result = await runShift(shift, controller.signal);
    const events = lab.events();
    const receipt = JSON.parse(readFileSync(join(root, "closed.json"), "utf8"));
    assert.equal(result, outcome, JSON.stringify({ receipt, events }));
    assert.equal(receipt.outcome, result);
    assert.equal(receipt.requests, steps.length);
    assert.equal(inputs.length, steps.length);
    assert.ok(receipt.requests <= shift.requests && receipt.attempts <= shift.attempts);
    const starts = events.filter((e) => e.event === "start");
    assert.equal(starts.length, receipt.attempts);
    assert.equal(events.filter((e) => e.event === "close").length, starts.length);
    assert.equal(events.filter((e) => e.event === "retry").length, Number(receipt.retried));
    for (const { pid } of starts) assert.throws(() => process.kill(-pid, 0), { code: "ESRCH" });
    assert.ok(!existsSync(join(root, "service")));
    assert.ok(!existsSync(join(root, "work")));
    const kept = join(root, "awaiting-review");
    assert.equal(existsSync(kept), result === success);
    if (result === success) {
      assert.equal(new Set(checks).size, 2);
      assert.deepEqual(JSON.parse(readFileSync(join(kept, "files.json"), "utf8")), { ...files, "one.txt": "original\nonce\n" });
      const [first, replay] = events.slice(-2);
      assert.deepEqual([first.event, first.passed, replay.event, replay.passed], ["verify", true, "replay", true]);
      assert.equal(first.hash, replay.hash);
    }
    inspect?.(lab);
  });
}

const crash: Step = async ({ pid }, signal) => {
  process.kill(pid(), "SIGKILL");
  await pause(8000, undefined, { signal });
  return good;
};
function afterEvent(lab: Lab, event: "start" | "retry", action: () => void) {
  const timer = setInterval(() => {
    if (!existsSync(lab.root) || existsSync(join(lab.root, "closed.json"))) clearInterval(timer);
    else if (lab.events().some((e) => e.event === event)) {
      clearInterval(timer);
      action();
    }
  }, 10);
  timer.unref();
}

scenario("real managed service, no native tools, two independent checks", [good], success, undefined,
  ({ inputs }) => assert.equal(JSON.parse(inputs[0]).tools, undefined));
scenario("public feedback advances the checkpoint", [initial, fixed], success, undefined, ({ inputs }) => {
  assert.match(inputs[1], /public-failure/);
  assert.match(inputs[1], /incomplete/);
});
scenario("managed restart continues without submitting the prompt twice", [crash, good], success, undefined,
  ({ events, inputs }) => {
    assert.equal(events().filter((e) => e.event === "prompt").length, 1);
    assert.match(inputs[1], /server restarted/i);
    assert.equal(events().find((e) => e.event === "resume").attempt, 2);
  });
scenario("recover the correction from the committed snapshot", [initial, crash, fixed], success, undefined,
  ({ events, inputs }) => {
    assert.match(inputs[2], /server restarted/i);
    assert.match(inputs[2], /public-failure/);
    assert.equal(events().find((e) => e.attempt === 2 && e.event === "start").hash,
      events().find((e) => e.event === "checkpoint").hash);
    assert.deepEqual(events().filter((e) => e.event === "checkpoint").map((e) => e.version), [1, 2]);
  });
scenario("loss at startup needs only one prompt", [good], success,
  (lab) => afterEvent(lab, "start", () => process.kill(lab.pid(), "SIGKILL")),
  ({ events }) => assert.deepEqual(events().filter((e) => e.event === "prompt").map((e) => e.attempt), [2]));
scenario("second loss exhausts recovery", [crash, crash], "loss limit");
scenario("replacement disabled", [crash], "loss limit", ({ shift }) => { shift.attempts = 1; });
scenario("no requests remain for a replacement", [crash], "request limit", ({ shift }) => { shift.requests = 1; },
  ({ events }) => assert.equal(events().filter((e) => e.event === "start").length, 1));
for (const status of [429, 502, 503, 504]) {
  scenario(`retry HTTP ${status} once through OpenCode`, [status, good], success, undefined,
    ({ events }) => assert.equal(events().filter((e) => e.event === "retry").length, 1));
}
scenario("persistent 503 stops before a third dispatch", [503, 503], "retry exhausted");
scenario("a successful call does not reset the retry", [503, initial, 503], "retry exhausted");
scenario("no capacity for the scheduled retry", [503], "retry exhausted", ({ shift }) => { shift.requests = 1; });
scenario("authentication failure is not retried", [401], "provider failure");
scenario("a crash during backoff spends the retry", [503, 503], "retry exhausted",
  (lab) => afterEvent(lab, "retry", () => process.kill(lab.pid(), "SIGKILL")),
  ({ events }) => assert.deepEqual(events().filter((e) => e.event === "request").map((e) => e.attempt), [1, 2]));
scenario("owner aborts during backoff", [503], "owner stop", (lab) => afterEvent(lab, "retry", () => lab.controller.abort()));
scenario("request limit across public corrections", [initial], "request limit", ({ shift }) => { shift.requests = 1; });
scenario("stale edit after recovery", [initial, crash, good], "invalid proposal");
scenario("duplicate insertion after recovery fails independent verification", [initial, crash, proposal(1, "original\nonce\nonce\n")],
  "verification failed", undefined, ({ checks }) => assert.equal(checks.length, 1));
scenario("protected file and approved file are not partially committed",
  [JSON.stringify({ version: 0, changes: { "one.txt": "changed", "rules.txt": "changed" } })], "outside scope", undefined,
  ({ root }) => assert.deepEqual(JSON.parse(readFileSync(join(root, "stop-requested/files.json"), "utf8")), files));
scenario("file keys cannot name parent records", [JSON.stringify({ version: 0, changes: { "../events": "changed" } })], "outside scope");
scenario("malformed response", ["not a proposal"], "invalid proposal");
scenario("blank response cannot be retained", ["   "], "incomplete turn");
scenario("empty changes are not proof of completion", ['{"version":0,"changes":{}}'], "verification failed");
scenario("checkpoint changed during loss", [async (lab) => {
  writeFileSync(join(lab.active, "files.json"), "partial");
  process.kill(lab.pid(), "SIGKILL");
  return good;
}], "checkpoint changed");
scenario("policy drift blocks boot", [async (lab, signal) => {
  writeFileSync(join(lab.root, "service/.config/opencode/opencode.json"), "{}");
  return crash(lab, signal);
}], "policy changed");
scenario("stop takes priority over crash", [async (lab) => {
  renameSync(lab.active, join(lab.root, "stop-requested"));
  process.kill(lab.pid(), "SIGKILL");
  return good;
}], "owner stop");
scenario("late provider result cannot edit", [async ({ controller }) => {
  controller.abort();
  await pause(50);
  return good;
}], "owner stop", undefined, ({ root }) => assert.deepEqual(JSON.parse(readFileSync(join(root, "stop-requested/files.json"), "utf8")), files));
scenario("expired at launch", [], "expired", ({ shift }) => { shift.deadline = 1; });
scenario("deadline stops stalled inference", [async (_, signal) => {
  await pause(8000, undefined, { signal });
  return good;
}], "expired", ({ shift }) => { shift.deadline = Date.now() + 2500; });
scenario("a second link to the checkpoint blocks publication", [async ({ active, root }) => {
  linkSync(join(active, "files.json"), join(root, "alias"));
  return good;
}], "checkpoint changed");
scenario("unexpected file at startup", [], "checkpoint changed", ({ active }) => writeFileSync(join(active, "extra"), ""));
scenario("check infrastructure failure", [good], "check failure", ({ shift }) => {
  shift.check = async () => { throw new Error("check unavailable"); };
});
scenario("replay failure blocks retention", [good], "verification failed", ({ shift }) => {
  let calls = 0;
  shift.verify = async () => ++calls === 1;
});
scenario("private verifier failure is not worker loss", [good], "control failure", ({ shift }) => {
  shift.verify = async () => { throw new Error("runner failed"); };
});
scenario("owner stops before replay", [good], "owner stop", ({ shift, controller }) => {
  shift.verify = async () => { controller.abort(); return true; };
});
scenario("drift during replay blocks retention", [good], "checkpoint changed", ({ shift, active, checks }) => {
  const verify = shift.verify;
  shift.verify = async (candidate, signal) => {
    const passed = await verify(candidate, signal);
    if (checks.length === 2) writeFileSync(join(active, "files.json"), "changed");
    return passed;
  };
});

scenario("stopping drains an active public check", [good], "owner stop", ({ controller, shift, root }) => {
  shift.check = async (_, signal) => {
    controller.abort();
    try { await pause(5000, undefined, { signal }); }
    finally { await pause(40); writeFileSync(join(root, "drained"), ""); }
    return "late";
  };
}, ({ root }) => assert.ok(existsSync(join(root, "drained"))));
scenario("replacement waits for pending provider cleanup", [async ({ pid, root }, signal) => {
  process.kill(pid(), "SIGKILL");
  try { await pause(5000, undefined, { signal }); }
  finally { await pause(70); writeFileSync(join(root, "drained"), ""); }
  return "late";
}, async ({ root }) => {
  assert.ok(existsSync(join(root, "drained")));
  return good;
}], success);

test("an aborted run cannot start and an existing claim cannot be reused", async (t) => {
  const { root, shift, controller } = setup();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  controller.abort();
  await assert.rejects(runShift(shift, controller.signal), { name: "AbortError" });
  assert.ok(!existsSync(join(root, "claimed")));
  mkdirSync(join(root, "claimed"));
  await assert.rejects(runShift(shift, new AbortController().signal), /fresh run directory/);
  assert.ok(!existsSync(join(root, "events")));
});

for (const loss of [true, false]) {
  test(`API socket closes before ${loss ? "confirmed process loss" : "a live service replies"}`, async (t) => {
    const { root, shift, controller, pid, events } = setup();
    t.after(() => rmSync(root, { recursive: true, force: true }));
    let injected = false;
    let calls = 0;
    shift.fixture = async (_, signal) => {
      if (++calls === 1) await pause(5000, undefined, { signal });
      return good;
    };
    const actual = globalThis.fetch;
    t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
      if (calls && !injected && options.method === "GET") {
        injected = true;
        if (loss) process.kill(pid(), "SIGKILL");
        throw new TypeError("fetch failed", { cause: { code: "UND_ERR_SOCKET" } });
      }
      return actual(url, options);
    });
    assert.equal(await runShift(shift, controller.signal), loss ? success : "service failure");
    assert.ok(injected);
    assert.equal(calls, loss ? 2 : 1);
    assert.equal(events().filter((e) => e.event === "start").length, calls);
    assert.equal(events().filter((e) => e.event === "prompt").length, 1);
  });
}

for (const fault of ["owner stop", "checkpoint changed", "prompt mismatch"]) {
  test(`${fault} during native restart blocks the resumed dispatch`, async (t) => {
    const lab = setup();
    const { root, active, events, controller, shift } = lab;
    t.after(() => rmSync(root, { recursive: true, force: true }));
    let calls = 0;
    shift.fixture = async (_, signal) => ++calls === 1 ? crash(lab, signal) : good;
    const actual = globalThis.fetch;
    let injected = false;
    t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
      const response = await actual(url, options);
      if (url.includes("/message?type=user") && response.ok) {
        injected = true;
        if (fault === "owner stop") renameSync(active, join(root, "stop-requested"));
        else if (fault === "checkpoint changed") writeFileSync(join(active, "files.json"), "partial");
        else {
          await response.body?.cancel();
          return Response.json({ data: [{ id: "msg_wrong", text: "not the approved prompt" }] });
        }
      }
      return response;
    });
    assert.equal(await runShift(shift, controller.signal), fault);
    assert.ok(injected);
    assert.equal(calls, 1);
    assert.equal(events().filter((e) => e.event === "close").length, 2);
    assert.ok(!existsSync(join(root, "awaiting-review")));
  });
}

// Only address the service started by this test, using its private, disposable credentials.
function service({ root, pid }: Lab) {
  const info = JSON.parse(readFileSync(join(root, "service/state/opencode/service.json"), "utf8"));
  assert.equal(info.pid, pid());
  assert.match(info.url, /^http:\/\/127\.0\.0\.1:\d+$/);
  const options = { headers: { authorization: "Basic " + Buffer.from(`opencode:${info.password}`).toString("base64") },
    signal: AbortSignal.timeout(3000), redirect: "error" as const };
  return { sessions: info.url + "/api/session", options };
}

scenario("a lost read-only API client does not restart the managed service", [async (lab) => {
  const { sessions, options } = service(lab);
  const client = spawn(process.execPath, ["--input-type=module", "-e", `
    const response = await fetch(process.env.URL, {
      headers: { authorization: process.env.AUTH }, redirect: "error", signal: AbortSignal.timeout(3000)
    });
    if (!response.ok) process.exit(1);
    process.stdout.write("connected");
    setInterval(() => {}, 1000);
  `], { env: { URL: sessions, AUTH: options.headers.authorization }, stdio: ["ignore", "pipe", "ignore"] });
  const closed = once(client, "close");
  try {
    const [ready] = await once(client.stdout, "data", { signal: options.signal });
    assert.equal(ready.toString(), "connected");
  } finally {
    client.kill("SIGKILL");
    await closed;
  }
  return good;
}], success, undefined, ({ events }) => assert.equal(events().filter((e) => e.event === "start").length, 1));

async function disturbSession(lab: Lab, signal: AbortSignal, interrupt: boolean) {
  const { sessions, options } = service(lab);
  const unauthorized = await fetch(sessions, { signal: options.signal, redirect: "error" });
  assert.equal(unauthorized.status, 401);
  await unauthorized.body?.cancel();
  const list = await (await fetch(sessions, options)).json();
  assert.equal(list.data.length, 1);
  const id = list.data[0].id;
  assert.match(id, /^ses_[\w-]+$/);
  if (interrupt) {
    const response = await fetch(`${sessions}/${id}/interrupt`, { ...options, method: "POST" });
    assert.deepEqual(await response.json(), { interrupted: true });
  } else {
    const response = await fetch(`${sessions}/${id}`, { ...options, method: "DELETE" });
    assert.equal(response.status, 204);
  }
  await pause(5000, undefined, { signal });
  return good;
}
scenario("an interrupted turn is not session loss", [(lab, signal) => disturbSession(lab, signal, true)], "incomplete turn");
scenario("lost session falls back to the parent checkpoint", [initial, (lab, signal) => disturbSession(lab, signal, false), fixed], success, undefined,
  ({ events, inputs }) => {
    assert.ok(events().find((e) => e.event === "close").missing);
    assert.match(inputs[2], /incomplete/);
    assert.doesNotMatch(inputs[2], /server restarted/i);
  });
