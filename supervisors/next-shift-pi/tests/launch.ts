import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { setTimeout as pause } from "node:timers/promises";
import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { test, type TestContext } from "node:test";
import { platformFiles, temporary } from "../../platform.ts";

assert.ok(process.env.PI_PACKAGE, "Set PI_PACKAGE to the trusted Pi 1.12.0 package");
const source = join(import.meta.dirname, "..");

function setup(t: TestContext) {
  const root = temporary + "/shift-launch-" + randomUUID();
  const task = {
    mode: "pi-offline", prompt: "Fix the greeting", deadline: Date.now() + 30_000,
    requests: 7, attempts: 2, attemptMs: 10_000, turns: 6, tools: 5,
    files: { greeting: "hello", rules: "Keep the accent" }, editable: ["greeting"],
    proposed: { greeting: "Héllo!" }, expected: { greeting: "Héllo!" },
  };
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function call(input: unknown, digest?: string, host = source, target = root) {
    const command = digest === undefined ? ["check", target] : ["run", target, digest];
    const result = spawnSync(process.execPath, [join(host, "launch.ts"), ...command], {
      env: { PI_PACKAGE: process.env.PI_PACKAGE }, input: JSON.stringify(input), encoding: "utf8", timeout: 35_000,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    return { code: result.status, output: result.stdout.trim(), error: result.stderr.trim() };
  }
  function check(input: unknown, host = source) {
    const result = call(input, undefined, host);
    assert.equal(result.code, 0, result.error);
    assert.match(result.output, /^[a-f0-9]{64}$/);
    assert.equal(existsSync(root), false);
    return result.output;
  }
  const read = (name: string) => readFileSync(join(root, name), "utf8");
  return { root, task, call, check, read };
}

for (const name of ["greeting", "two replacements"]) {
  test(`${name}: check, run and replay the same bytes`, (t) => {
    const { task, call, check, read } = setup(t);
    const input = name === "greeting" ? task : {
      ...task, prompt: "Update both labels", files: { a: "1", b: "2" }, editable: ["a", "b"],
      proposed: { a: "11", b: "22" }, expected: { a: "11", b: "22" },
    };
    const digest = check(input);
    assert.deepEqual(call(input, digest), { code: 0, output: "awaiting review", error: "" });
    assert.equal(read("input.sha256"), digest);
    const bytes = JSON.stringify({ ...input.files, ...input.expected });
    assert.equal(read("awaiting-review/files.json"), bytes);
    for (const phase of ["initial", "replay"]) assert.deepEqual(JSON.parse(read(phase + ".json")), {
      hash: createHash("sha256").update(bytes).digest("hex"), passed: true,
    });
    assert.deepEqual(JSON.parse(read("closed.json")), {
      attempts: 1, requests: input.editable.length + 2, outcome: "awaiting review",
    });
    assert.equal(call(input, digest).code, 1, "cannot reuse a run");
  });
}

for (const [label, change] of Object.entries({
  live: { mode: "live" }, fallback: { provider: "other" }, shell: { command: "true" },
  expired: { deadline: 1 }, budget: { requests: 2 }, attempts: { attempts: 3 }, malformed: { files: [] },
  scope: { proposed: { greeting: "ok", rules: "replace" } }, unchanged: { expected: { greeting: "hello" } },
  ambiguous: { editable: ["greeting", "greeting"] }, option: { prompt: "--help" },
})) {
  test(`reject ${label} before creating a run`, (t) => {
    const { root, task, call } = setup(t);
    const result = call({ ...task, ...change });
    assert.equal(result.code, 1);
    assert.equal(result.output, "");
    assert.equal(existsSync(root), false);
  });
}

test("a changed assignment or destination cannot use the checked digest", (t) => {
  const { task, root, call, check } = setup(t);
  const digest = check(task);
  assert.match(call({ ...task, requests: 10 }, digest).error, /changed/);
  assert.match(call(task, digest, source, root + "-other").error, /changed/);
  assert.equal(existsSync(root) || existsSync(root + "-other"), false);
});

test("an incorrect proposal passes the public application check but fails independent verification", (t) => {
  const { root, task, call, check, read } = setup(t);
  task.proposed.greeting = "Hello!";
  const result = call(task, check(task));
  assert.equal(result.code, 1);
  assert.equal(result.output, "hold");
  assert.equal(JSON.parse(read("initial.json")).passed, false);
  assert.equal(existsSync(join(root, "replay.json")), false);
  assert.equal(existsSync(join(root, "awaiting-review")), false);
});

// Faults are confined to a disposable copy. Never add crash switches to the launcher.
for (const fault of ["crash", "session", "retry", "stop"]) {
  test(`${fault} during a real Pi assignment`, async (t) => {
    const { root, task, call, check, read } = setup(t);
    const base = mkdtempSync(temporary + "/shift-host-");
    const host = join(base, "host");
    mkdirSync(host);
    for (const file of platformFiles) copyFileSync(file, join(base, basename(file)));
    t.after(() => rmSync(base, { recursive: true, force: true }));
    for (const name of ["launch.ts", "worker.ts", "supervisor.ts"]) copyFileSync(join(source, name), join(host, name));
    const extension = readFileSync(join(source, "offline.ts"), "utf8");
    const inject = fault === "retry" ?
      'steps.unshift(message("", { stopReason: "error", errorMessage: "503 Service Unavailable" }));' :
      `if (edits.length) pi.on("tool_result", () => { ${fault === "session" ? "process.exit(0)" :
        fault === "crash" ? 'process.kill(process.pid, "SIGKILL")' : 'return new Promise(() => {})'} });`;
    writeFileSync(join(host, "offline.ts"), extension.replace("  provider.setResponses", `  ${inject}\n  provider.setResponses`));
    const digest = check(task, host);
    // The owner signals the launcher. A restricted worker must not be able to signal its parent.
    async function cancel() {
      const child = spawn(process.execPath, [join(host, "launch.ts"), "run", root, digest], {
        env: { PI_PACKAGE: process.env.PI_PACKAGE }, stdio: ["pipe", "ignore", "ignore"], timeout: 15_000,
      });
      const closed = once(child, "close");
      child.stdin.end(JSON.stringify(task));
      while (child.exitCode === null && !child.signalCode &&
        !(existsSync(join(root, "events")) && read("events").includes('"edit"'))) await pause(10);
      assert(child.kill("SIGTERM"));
      return { code: (await closed)[0], error: "" };
    }
    const result = fault === "stop" ? await cancel() : call(task, digest, host);
    const receipt = JSON.parse(read("closed.json"));
    const events = read("events").trim().split("\n").map(line => JSON.parse(line));
    assert.equal(events.filter(e => e.event === "edit").length, 1);
    for (const start of events.filter(e => e.event === "start")) assert.throws(() => process.kill(start.pid, 0), { code: "ESRCH" });
    if (fault === "stop") {
      assert.equal(result.code, 1);
      assert.equal(receipt.outcome, "parent abort");
      assert.equal(receipt.attempts, 1);
      assert.ok(existsSync(join(root, "stop-requested")) && !existsSync(join(root, "awaiting-review")));
    } else {
      assert.equal(result.code, 0, result.error);
      assert.equal(receipt.outcome, "awaiting review");
      assert.equal(receipt.attempts, fault === "retry" ? 1 : 2);
      assert.equal(JSON.parse(read("awaiting-review/files.json")).greeting, task.expected.greeting);
      if (fault === "retry") assert.equal(events.find(e => e.event === "close").retries, 1);
      else assert.deepEqual(JSON.parse(read("attempt-2/edits.json")), []);
    }
  });
}
