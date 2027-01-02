import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import { test, type TestContext } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { platformFiles, temporary } from "../../platform.ts";

assert(process.env.CODEX_BIN);
const source = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(path, "utf8");

function setup(t: TestContext, scenario = "repair") {
  const base = mkdtempSync(temporary + "/codex-host-");
  const host = join(base, "host");
  mkdirSync(host);
  for (const file of platformFiles) copyFileSync(file, join(base, basename(file)));
  const root = temporary + "/codex-run-" + randomUUID();
  t.after(() => {
    rmSync(base, { recursive: true });
    rmSync(root, { recursive: true, force: true });
  });
  const auth = join(host, "auth.json");
  const deadline = Date.now() + 120_000;
  const claims = { "https://api.openai.com/auth": { chatgpt_account_id: "example" },
    exp: Math.floor(deadline / 1000) + (scenario === "expiry" ? 300 : 600) };
  const token = "synthetic." + Buffer.from(JSON.stringify(claims)).toString("base64url") + ".unsigned";
  writeFileSync(auth, JSON.stringify({ auth_mode: "chatgpt", tokens: { access_token: token, account_id: "example" } }),
    { mode: 0o600 });
  copyFileSync(join(source, "supervisor.ts"), join(host, "supervisor.ts"));
  writeFileSync(join(host, "subscription.ts"), read(join(source, "tests/transport.mjs")) + read(join(source, "subscription.ts")));
  // Disable the OS network grant in the disposable host, independently of the simulated fetch.
  const entry = join(host, "live.ts");
  const script = read(join(source, "live.ts")).replace("const online = reader && access.live;", "const online = false;")
    .replace("env: { HOME:", `env: { SCENARIO: '${scenario}', HOME:`)
    .replace("[transport, mode, auth]", '[transport, mode, auth, admissions > 1 ? "retried" : "first"]');
  assert.match(script, /const online = false;/);
  writeFileSync(entry, script);
  const env = { CODEX_AUTH: auth, CODEX_BIN: process.env.CODEX_BIN };
  const task = { mode: "codex-live", deadline, requests: 5, tools: 3, files: { "cap.mjs": "export default n => n;" },
    prompt: "Clamp the argument to [0, 4].", editable: "cap.mjs", control: "export default n => n < 0 ? 0 : n > 4 ? 4 : n; // known-good",
    cases: [{ id: "public", public: true, input: -2, expected: 0 }, { id: "private-case", public: false, input: 6, expected: 4 },
      { id: "positive", public: false, input: 1, expected: 1 }] };
  function call(mode: string, digest?: string) {
    const args = [entry, mode, root];
    if (digest) args.push(digest);
    const result = spawnSync(process.execPath, args, { env, encoding: "utf8", input: JSON.stringify(task), timeout: 30_000 });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.doesNotMatch(result.stdout + result.stderr, /synthetic\.|unsigned|Bearer/);
    return result;
  }
  const record = (path: string) => JSON.parse(read(join(root, path)));
  function prepare() {
    const digest = JSON.parse(call("check").stdout).digest;
    assert(!existsSync(root));
    assert.equal(call("preflight", digest).status, 0);
    const { evidence, ...summary } = record("preflight.json");
    assert.equal(evidence.length, 5);
    assert.deepEqual(summary, { digest, admissions: 1, dispatches: 0 });
    assert.deepEqual(record("preflight/controls.json").defects, ["public", "private-case"]);
    return digest;
  }
  return { root, task, env, entry, call, record, prepare };
}

for (const scenario of ["repair", "retry", "reset", "denied", "busy", "truncated", "mismatch", "invalid", "wrong",
  "untyped", "untyped-crossed", "untyped-orphan", "untyped-no-model", "untyped-prefix", "plain"]) {
  test(`native Sol request, isolated synthetic transport: ${scenario}`, t => {
    const { root, call, prepare, record } = setup(t, scenario);
    const digest = prepare();
    const ok = ["repair", "retry", "reset", "untyped"].includes(scenario);
    assert.equal(call("run", digest).status, ok ? 0 : 1);
    const result = record("run/closed.json");
    assert(!readdirSync(join(root, "run")).some(name => /^(worker-|test-)/.test(name)));
    assert.equal(existsSync(join(root, "run/awaiting-review")), ok);
    const requests: Record<string, number> = { repair: 4, untyped: 4, wrong: 4, busy: 2, retry: 5, reset: 5 };
    assert.equal(result.requests, requests[scenario] ?? 1);
    assert.equal(result.retried, ["retry", "reset", "busy"].includes(scenario));
    if (ok) {
      assert.equal(result.outcome, "awaiting review");
      assert.equal(record("run/receipt.json").answers, 4);
      assert.deepEqual(record("run/initial.json"), record("run/replay.json"));
      assert.equal(call("run", digest).status, 1);
    } else if (scenario === "wrong") assert.deepEqual(record("run/initial.json").failed, ["private-case"]);
    const failures: Record<string, string> = {
      truncated: "missing completion", mismatch: "model mismatch", invalid: "invalid event JSON",
      "untyped-crossed": "response ID mismatch", "untyped-orphan": "missing creation",
      "untyped-no-model": "model mismatch", "untyped-prefix": "invalid stream framing", plain: "unexpected content type",
    };
    const metrics = read(join(root, "run/metrics"));
    if (failures[scenario]) {
      assert.deepEqual(JSON.parse(metrics.trim().split("\n").at(-1) ?? ""), { failure: failures[scenario] });
      assert.equal(record("run/receipt.json").answers, 0);
    }
    assert.doesNotMatch(metrics + read(join(root, "run/events")), /synthetic\.|Bearer|cap\.mjs|Fixed|private-case/);
  });
}

test("missing or changed closure evidence blocks dispatch", t => {
  const { root, prepare, call } = setup(t);
  const digest = prepare();
  writeFileSync(join(root, "preflight/closed.json"), "{}");
  assert.equal(call("run", digest).status, 1);
  assert(!existsSync(join(root, "run")));
});

test("an expiring subscription cannot authorize a live phase", t => {
  const { root, call } = setup(t, "expiry");
  const digest = JSON.parse(call("check").stdout).digest;
  assert.equal(call("preflight", digest).status, 1);
  assert(!existsSync(join(root, "preflight.json")));
  assert.equal(call("run", digest).status, 1);
});

test("preflight binds the assignment and executable sources", t => {
  const { root, task, prepare, entry, call } = setup(t);
  const digest = prepare();
  task.requests++;
  assert.equal(call("run", digest).status, 1);
  task.requests--;
  writeFileSync(entry, read(entry) + "\n");
  assert.equal(call("run", digest).status, 1);
  assert(!existsSync(join(root, "run")));
});

async function interrupt(t: TestContext, scenario: "hang" | "loss") {
  const { task, prepare, entry, env, root, record } = setup(t, scenario);
  const child = spawn(process.execPath, [entry, "run", root, prepare()], { env, timeout: 20_000 });
  const closed = once(child, "close");
  child.stdin.end(JSON.stringify(task));
  const run = join(root, "run");
  const marker = join(run, "metrics");
  while (child.exitCode === null && !child.signalCode && !(existsSync(marker) && read(marker).includes('"dispatch"'))) await pause(20);
  assert(child.exitCode === null && !child.signalCode && read(marker).includes('"dispatch"'));
  const loss = scenario === "loss";
  if (loss) {
    const first = JSON.parse(read(join(run, "events")).split("\n")[0]);
    assert(first.event === "start" && Number.isSafeInteger(first.pid) && first.pid > 1);
    process.kill(first.pid, "SIGKILL");
  } else renameSync(join(run, "active"), join(run, "stop-requested"));
  assert.equal((await closed)[0], loss ? 0 : 1);
  assert.equal(record("run/closed.json").outcome, loss ? "awaiting review" : "owner stop");
  assert.equal(record("run/closed.json").attempts, loss ? 2 : 1);
  assert.equal(record("run/receipt.json").dispatches, loss ? 5 : 1);
  assert(!readdirSync(run).some(name => name.startsWith("worker-")));
}

test("owner stop drains a pending transport without replacement", t => interrupt(t, "hang"));
test("worker loss drains the pending transport before replacement", t => interrupt(t, "loss"));
