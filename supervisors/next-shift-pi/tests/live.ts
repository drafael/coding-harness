// Real launcher and Pi SDK, synthetic credentials, no provider network access.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { basename, join } from "node:path";
import { test, type TestContext } from "node:test";
import { platformFiles, temporary } from "../../platform.ts";

assert.ok(process.env.PI_PACKAGE);
const source = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(path, "utf8");

function setup(t: TestContext, scenario = "sdk-repair") {
  const base = mkdtempSync(temporary + "/pi-host-");
  const host = join(base, "host");
  mkdirSync(host);
  for (const file of platformFiles) copyFileSync(file, join(base, basename(file)));
  const root = temporary + "/pi-task-" + randomUUID();
  t.after(() => {
    rmSync(base, { recursive: true });
    rmSync(root, { recursive: true, force: true });
  });
  const auth = join(host, "synthetic.json");
  const claims = { "https://api.openai.com/auth": { chatgpt_account_id: "synthetic-account" } };
  const access = "synthetic." + Buffer.from(JSON.stringify(claims)).toString("base64") + ".unsigned";
  const deadline = Date.now() + (scenario === "sdk-java" ? 300_000 : 120_000);
  const token = { type: "oauth", access, refresh: "", expires: deadline + (scenario === "expiry" ? 300_000 : 600_000) };
  writeFileSync(auth, JSON.stringify({ "openai-codex": token }), { mode: 0o600 });
  for (const name of ["sdk.ts", "worker.ts", "supervisor.ts", "maven.ts"]) copyFileSync(join(source, name), join(host, name));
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
  const script = original.replace("const online = !preflight;", "const online = false;")
    .replace("[modules, sdk, PI_AUTH]", `[modules, sdk, PI_AUTH, "${transport}"]`)
    .replace('const reads = `', `launch.args.unshift("--allow-fs-read=${transport}", "--import", "${transport}");
        Object.assign(launch.env, { SCENARIO: "${scenario}", ATTEMPT: String(attempt) });
        const reads = \`(literal "${transport}")`);
  assert.match(script, /const online = false;/);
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
      encoding: "utf8", input: JSON.stringify(task), timeout: scenario === "sdk-java" ? 150_000 : 40_000 });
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
  return { root, task, call, check, record, auth, entry, host };
}

// Opt in with local, reviewed Java/Maven installations and a populated offline cache.
if (process.env.PI_MAVEN_TESTS === "1") {
  function fixture(t: TestContext) {
    const context = setup(t, "sdk-java");
    const project = join(context.host, "project");
    const editable = "src/main/java/Cap.java";
    const file = "src/test/java/CapTest.java";
    const original = "class Cap { static int cap(int n) { return n; } }";
    mkdirSync(join(project, "src/main/java"), { recursive: true });
    mkdirSync(join(project, "src/test/java"), { recursive: true });
    writeFileSync(join(project, editable), original);
    writeFileSync(join(project, "pom.xml"), `<project>
      <modelVersion>4.0.0</modelVersion><groupId>example</groupId><artifactId>cap</artifactId><version>1</version>
      <properties><maven.compiler.release>21</maven.compiler.release></properties>
      <dependencies><dependency><groupId>org.junit.jupiter</groupId><artifactId>junit-jupiter</artifactId>
        <version>6.1.3</version><scope>test</scope></dependency></dependencies>
      <build><plugins>${["resources:3.5.0", "compiler:3.16.0", "surefire:3.5.6"].map(plugin => {
        const [name, version] = plugin.split(":");
        return `<plugin><artifactId>maven-${name}-plugin</artifactId><version>${version}</version></plugin>`;
      }).join("")}</plugins></build></project>`);
    const spec = `import java.nio.file.*;
      class CapTest {
        @org.junit.jupiter.api.Test void lower() throws Exception {
          if (System.getenv("PI_AUTH") != null) throw new Error();
          // Linux access(2) can report success even when Landlock denies the actual open.
          org.junit.jupiter.api.Assertions.assertThrows(FileSystemException.class,
              () -> Files.readString(Path.of("${context.auth}")));
          if (Cap.cap(-1) != 0) throw new AssertionError("lower bound");
        }
      }`;
    writeFileSync(join(project, file), spec);
    const maven = { project, javaHome: process.env.JAVA_HOME, mavenHome: process.env.MAVEN_HOME,
      repository: process.env.MAVEN_REPO_LOCAL, test: "CapTest#lower" };
    const input = { file, oldText: "cap(-1)", newText: "cap(-3)" };
    Object.assign(context.task, { maven, editable, prompt: "Repair Cap", attemptMs: 60_000, files: { [editable]: original },
      control: original.replace("return n;", "return n < 0 ? 0 : n;"), cases: [
        { id: "public", public: true, input: null, expected: "pass" },
        { id: "hidden", public: false, input, expected: "pass" },
        { id: "contrast", public: false, input: { ...input, newText: "cap(1)" }, expected: { assertion: "lower bound" } },
      ] });
    return { ...context, project, file, spec, maven, input };
  }

  test("Maven: rehearse a source repair, public test, assertion contrast and independent replay", t => {
    const { call, check, record, project, file, spec } = fixture(t);
    const digest = check();
    assert.equal(call("preflight", digest).status, 0);
    assert.deepEqual(record("preflight/controls.json").defects, ["public", "hidden"]);
    writeFileSync(join(project, file), spec + "\n");
    assert.equal(call("run", digest).status, 1);
    writeFileSync(join(project, file), spec);
    assert.equal(call("run", digest).status, 0);
    assert.equal(record("run/receipt.json").dispatches, 4);
    const initial = record("run/initial.json");
    assert.deepEqual(initial.tests, ["public", "hidden", "contrast"]);
    assert.deepEqual(initial.failures, []);
    assert.deepEqual(record("run/replay.json"), initial);
    assert(!existsSync(join(project, "target")));
  });

  test("Maven: cancel a running Surefire fork and drain it before closing preflight", async t => {
    const { task, project, file, spec, root, check, entry, auth } = fixture(t);
    writeFileSync(join(project, file), spec.replace("if (Cap.cap", `
          Files.writeString(Path.of("fork"), Long.toString(ProcessHandle.current().pid()));
          Thread.sleep(60000);
          if (Cap.cap`));
    const child = spawn(process.execPath, [entry, "preflight", root, check()], {
      env: { PI_PACKAGE: process.env.PI_PACKAGE, PI_AUTH: auth }, stdio: ["pipe", "ignore", "ignore"], timeout: 45_000,
    });
    const closed = once(child, "close");
    child.stdin.end(JSON.stringify(task));
    const dry = join(root, "preflight");
    let fork = 0;
    while (!fork && child.exitCode === null && !child.signalCode) {
      await pause(25);
      const dir = existsSync(dry) && readdirSync(dry).find(name => name.startsWith("maven-"));
      if (dir && existsSync(join(dry, dir, "fork"))) fork = Number(read(join(dry, dir, "fork")));
    }
    assert.ok(fork > 0);
    renameSync(join(dry, "active"), join(dry, "stop-requested"));
    assert.deepEqual(await closed, [1, null]);
    assert.throws(() => process.kill(fork, 0), { code: "ESRCH" });
    assert.deepEqual(readdirSync(dry).sort(), ["sdk", "stop-requested"]);
  });

  test("Maven: reject selector options and patches outside the snapshot", t => {
    const { call, maven, input } = fixture(t);
    maven.test = "-DskipTests";
    assert.equal(call("check").status, 1);
    maven.test = "CapTest#lower";
    input.file = "src/main/java/../../../other.java";
    assert.equal(call("check").status, 1);
  });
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
