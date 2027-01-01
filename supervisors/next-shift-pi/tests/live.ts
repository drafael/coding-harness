// Real launcher and Pi SDK, synthetic credentials, no provider network access.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

assert.ok(process.env.PI_PACKAGE);
const source = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(path, "utf8");

function setup(t: TestContext, scenario = "sdk-repair") {
  const host = mkdtempSync("/private/tmp/pi-host-");
  const root = "/private/tmp/pi-task-" + randomUUID();
  t.after(() => {
    rmSync(host, { recursive: true });
    rmSync(root, { recursive: true, force: true });
  });
  const auth = join(host, "synthetic.json");
  const claims = { "https://api.openai.com/auth": { chatgpt_account_id: "synthetic-account" } };
  const access = "synthetic." + Buffer.from(JSON.stringify(claims)).toString("base64") + ".unsigned";
  const deadline = Date.now() + 120_000;
  const token = { type: "oauth", access, refresh: "", expires: deadline + (scenario === "expiry" ? 300_000 : 600_000) };
  writeFileSync(auth, JSON.stringify({ "openai-codex": token }), { mode: 0o600 });
  for (const name of ["sdk.ts", "worker.ts", "supervisor.ts"]) copyFileSync(join(source, name), join(host, name));
  // Keep the injection outside the published launcher. Deny network even with Node's live-mode flag.
  if (scenario === "wrong endpoint") {
    // Redirect the SDK's first request to an unapproved URL before it reaches the transport guard.
    const sdk = join(host, "sdk.ts");
    const code = read(sdk).replace("const admit = guard(selected.access, agentDir, cutoff);", `$&
      const guarded = globalThis.fetch;
      globalThis.fetch = (_url, init) => guarded("https://example.invalid/", init);`);
    writeFileSync(sdk, code);
  }
  const original = read(join(source, "live.ts"));
  const transport = join(host, "transport.mjs");
  copyFileSync(join(source, "tests/transport.mjs"), transport);
  const script = original.replace(", !preflight)", ", false)")
    .replace('const reads = `', `launch.args.unshift("--allow-fs-read=${transport}", "--import", "${transport}");
        Object.assign(launch.env, { SCENARIO: "${scenario}", ATTEMPT: String(attempt) });
        const reads = \`(literal "${transport}")`);
  assert.match(script, /sandbox\(reads, .*?, false\)/);
  assert.match(script, /launch.args.unshift/);
  const entry = join(host, "live.ts");
  writeFileSync(entry, script);
  const task = {
    mode: "pi-live", deadline, prompt: "Repair cap.mjs", files: { "cap.mjs": "export default n => n;", note: "keep" },
    editable: "cap.mjs", control: "export default n => n < 0 ? 0 : n > 4 ? 4 : n;",
    requests: 7, attemptMs: 15_000, turns: 6, tools: 5,
    cases: [
      { id: "negative", public: true, input: -1, expected: 0 },
      { id: "fraction", public: false, input: 2.5, expected: 2.5 },
      { id: "upper", public: false, input: 9, expected: 4 },
    ],
  };
  function call(mode: string, digest?: string) {
    const args = [entry, mode, root];
    if (digest) args.push(digest);
    const result = spawnSync(process.execPath, args, { env: { PI_PACKAGE: process.env.PI_PACKAGE, PI_AUTH: auth },
      encoding: "utf8", input: JSON.stringify(task), timeout: 40_000 });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.doesNotMatch(result.stdout + result.stderr, /synthetic|unsigned|Bearer/);
    return result;
  }
  function check(): string {
    const result = call("check");
    assert.equal(result.status, 0, result.stderr);
    assert(!existsSync(root));
    return JSON.parse(result.stdout).digest;
  }
  const record = (file: string) => JSON.parse(read(join(root, file)));
  return { root, task, call, check, record, auth, entry };
}

for (const scenario of ["sdk-repair", "sdk-recovery"]) {
  test(`${scenario}: require preflight, reconcile dispatches and replay the exact repair`, t => {
    const { root, call, check, record } = setup(t, scenario);
    const digest = check();
    assert.equal(call("run", digest).status, 1);
    assert(!existsSync(root));
    const dry = call("preflight", digest);
    assert.equal(dry.status, 0, dry.stderr);
    assert.deepEqual(record("preflight.json"), { digest, dispatches: 0 });
    assert.deepEqual(record("preflight/controls.json").defects, ["negative", "upper"]);
    const live = call("run", digest);
    assert.equal(live.status, 0, live.stderr);
    const recovery = scenario === "sdk-recovery";
    assert.partialDeepStrictEqual(record("run/receipt.json"), { digest, outcome: "awaiting review",
      attempts: recovery ? 2 : 1, requests: recovery ? 5 : 4, dispatches: recovery ? 5 : 4 });
    const bytes = read(join(root, "run/awaiting-review/files.json"));
    assert.equal(JSON.parse(bytes).note, "keep");
    for (const name of ["initial", "replay"]) assert.deepEqual(record(`run/${name}.json`), {
      hash: createHash("sha256").update(bytes).digest("hex"), tests: ["negative", "fraction", "upper"], failures: [],
    });
    assert.equal(call("run", digest).status, 1);
  });
}

test("renaming active during a preflight control stops the probe before SDK startup", async t => {
  const { task, root, check, entry, auth } = setup(t);
  task.control = "export default () => new Promise(done => setTimeout(done, 4000));";
  const child = spawn(process.execPath, [entry, "preflight", root, check()], {
    env: { PI_PACKAGE: process.env.PI_PACKAGE, PI_AUTH: auth }, stdio: ["pipe", "ignore", "ignore"], timeout: 15_000,
  });
  const closed = once(child, "close");
  child.stdin.end(JSON.stringify(task));
  const dry = join(root, "preflight");
  const probing = () => existsSync(dry) && readdirSync(dry).some(name => name.startsWith("probe-"));
  while (!probing() && child.exitCode === null && !child.signalCode) await pause(10);
  assert.ok(probing());
  const start = Date.now();
  renameSync(join(dry, "active"), join(dry, "stop-requested"));
  assert.deepEqual(await closed, [1, null]);
  assert.ok(Date.now() - start < 4000 && !probing());
  assert(!existsSync(join(dry, "events")) && !existsSync(join(root, "preflight.json")));
});

test("a different endpoint stops the SDK before transport dispatch", t => {
  const { root, call, check } = setup(t, "wrong endpoint");
  const digest = check();
  assert.equal(call("preflight", digest).status, 0);
  assert.equal(call("run", digest).status, 1);
  assert.equal(read(join(root, "run/attempt-1/metrics")).trim(), '{"admission":1}');
  assert(!existsSync(join(root, "run/attempt-1/dispatches")));
  assert(!existsSync(join(root, "run/receipt.json")));
});

test("checks cannot read the profile, spawn children or open sockets", t => {
  const { task, call, check, auth } = setup(t);
  task.control = `import {readFileSync} from 'node:fs';
    import {spawnSync} from 'node:child_process';
    import {createServer} from 'node:net';
    export default n => {
      if (process.env.PI_AUTH || process.permission.has('net')) return null;
      for (const probe of [() => readFileSync(${JSON.stringify(auth)}), () => readFileSync('../active/files.json'),
        () => spawnSync('/usr/bin/true'), () => createServer().listen(0)]) {
        try { probe(); return null; } catch (e) { if (e.code !== 'ERR_ACCESS_DENIED') throw e; }
      }
      return Math.max(0, Math.min(n, 4));
    };`;
  const result = call("preflight", check());
  assert.equal(result.status, 0, result.stderr);
});

for (const fault of ["expiry", "bad control", "changed scope", "missing evidence", "private failure"]) {
  test(`hold on ${fault}`, t => {
    const { root, task, call, check, record } = setup(t, fault);
    if (fault === "bad control") task.control = "export default () => 0;";
    if (fault === "private failure") {
      task.cases.push({ id: "four", public: false, input: 4, expected: 3 });
      task.control = "export default n => n === 4 ? 3 : Math.max(0, Math.min(n, 4));";
    }
    const digest = check();
    if (fault === "changed scope") task.files.note = "different";
    const dry = call("preflight", digest);
    if (fault === "missing evidence" || fault === "private failure") {
      assert.equal(dry.status, 0, dry.stderr);
      if (fault === "missing evidence") rmSync(join(root, "preflight/closed.json"));
      assert.equal(call("run", digest).status, 1);
      if (fault === "private failure") {
        assert.deepEqual(record("run/initial.json").failures, ["four"]);
        assert(!existsSync(join(root, "run/replay.json")));
      } else assert(!existsSync(join(root, "run")));
    } else {
      assert.equal(dry.status, 1);
      assert(!existsSync(join(root, "preflight.json")));
    }
    assert(!existsSync(join(root, "run/receipt.json")));
  });
}
