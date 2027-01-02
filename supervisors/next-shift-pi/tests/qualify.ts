import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { spawn, type ChildProcess } from "node:child_process";
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { isolate, temporary } from "../../platform.ts";

assert.ok(process.env.PI_PACKAGE, "Set PI_PACKAGE to the pi-coding-agent package directory");
const pi = realpathSync(process.env.PI_PACKAGE);
assert.equal(JSON.parse(readFileSync(join(pi, "package.json"), "utf8")).version, "1.12.0");
const baseline = { "cap.mjs": "export const cap = n => n;\n", "state.txt": "pending", "rules.txt": "rule" };

async function intervene(scenario: string, root: string, parent: ChildProcess) {
  const duringCheck = ["check-loss", "check-stop", "verify-stop"].includes(scenario);
  if (!duringCheck && !["stop", "race", "extra-on-crash", "drift", "missing"].includes(scenario)) return;
  const log = join(root, "events");
  const active = join(root, "active");
  while (parent.exitCode === null && !parent.signalCode) {
    const events = existsSync(log) ? readFileSync(log, "utf8") : "";
    if (duringCheck ? !existsSync(join(root, "checking")) : !events.includes('"edit"')) {
      await pause(10);
      continue;
    }
    if (scenario === "drift") return writeFileSync(join(active, "files.json"), "unexpected");
    if (scenario === "missing") return renameSync(active, join(root, "missing"));
    if (scenario === "extra-on-crash") writeFileSync(join(active, "extra"), "unexpected");
    else if (scenario !== "check-loss") renameSync(active, join(root, "stop-requested"));
    if (scenario === "race" || scenario === "extra-on-crash" || scenario === "check-loss") {
      const { pid } = JSON.parse(events.split("\n")[0]);
      assert.ok(Number.isSafeInteger(pid) && pid > 1);
      try { process.kill(pid, "SIGKILL"); }
      catch (error) { assert.partialDeepStrictEqual(error, { code: "ESRCH" }); }
    }
    return;
  }
}

function inspect(scenario: string, root: string, diagnostics: string) {
  const read = (name: string) => readFileSync(join(root, name), "utf8");
  if (scenario === "claimed" || scenario === "preabort") {
    assert.match(read("blocked"), scenario === "claimed" ? /already claimed/ : /AbortError/);
    assert.equal(existsSync(join(root, "events")), false);
    assert.deepEqual(JSON.parse(read("active/files.json")), baseline);
    return "blocked";
  }
  assert.ok(existsSync(join(root, "closed.json")), diagnostics);
  const result = JSON.parse(read("closed.json"));
  const events = read("events").trim().split("\n").map((line) => JSON.parse(line));
  if (scenario.startsWith("sdk-")) {
    const close = events.find((e) => e.event === "close");
    if (scenario === "sdk-recovery") {
      assert.partialDeepStrictEqual(close, { signal: "SIGKILL", retries: 1, answers: 2, admissions: 3 });
      assert.equal(read("attempt-1/dispatches"), "123");
      assert.equal(read("attempt-2/dispatches"), "34");
      // The task has seven requests total, even though each attempt permits eight turns.
      assert.equal(read("attempt-1/turns"), "7,6,5,");
      assert.equal(read("attempt-2/turns"), "4,3,");
      const starts = events.filter((e) => e.event === "start");
      const edits = events.filter((e) => e.event === "edit");
      assert.deepEqual(edits.map((e) => e.attempt), [1, 2]);
      assert.equal(starts[1].hash, edits[0].hash);
      assert.equal(JSON.parse(read("attempt-2/agent/settings.json")).retry.enabled, false);
    } else if (scenario === "sdk-repair" || scenario === "sdk-empty" || scenario === "sdk-retry") {
      assert.partialDeepStrictEqual(close, {
        exit: 0, settled: true, calls: 2, retries: 1, answers: 4,
        terminal: scenario === "sdk-retry" ? "error" : "stop",
      }, diagnostics);
      assert.equal(read("attempt-1/dispatches"), "1234");
      if (scenario === "sdk-repair") assert.equal(read("attempt-1/turns"), "4,3,2,1,");
    } else {
      assert.equal(close.exit, scenario === "sdk-preflight" ? 72 : 76, diagnostics);
      assert.equal(close.answers, 0);
      assert.equal(close.calls, 0);
    }
    assert.ok(!(diagnostics + read("events")).includes("synthetic-"));
  }
  if (scenario === "verify-timeout") assert.equal(read("timed-out"), "independent");
  if (scenario === "incorrect" || scenario === "incomplete" || scenario === "verify-timeout") {
    assert.ok(events.some((e) => e.event === "verification" && !e.passed));
    assert.ok(!existsSync(join(root, "replay.json")), "Do not replay a failed first check");
  }
  const replayFault = scenario === "replay-failure" || scenario === "replay-mismatch";
  if (result.outcome === "awaiting review" || replayFault) {
    const initial = JSON.parse(read("initial.json"));
    const replay = JSON.parse(read("replay.json"));
    const files = JSON.parse(read(replayFault ? "active/files.json" : "awaiting-review/files.json"));
    const hash = createHash("sha256").update(files["cap.mjs"]).digest("hex");
    assert.ok(initial.pid > 0 && replay.pid > 0 && initial.pid !== replay.pid);
    assert.partialDeepStrictEqual(initial, { hash, completed: true, matched: true });
    assert.partialDeepStrictEqual(replay, {
      hash, completed: scenario !== "replay-failure", matched: scenario !== "replay-mismatch",
    });
    assert.equal(events.find((e) => e.event === "verification").passed, !replayFault);
  }
  if (scenario === "extra-on-crash") assert.equal(events.filter((e) => e.event === "edit").length, 1);
  if (scenario === "sdk-empty" || scenario === "blank-reply") {
    assert.equal(events.filter((e) => e.event === "edit").length, 2);
    assert.partialDeepStrictEqual(events.find((e) => e.event === "close"), {
      terminal: "stop", settled: true, hasText: false,
    });
    assert.ok(!events.some((e) => e.event === "verification"));
  }
  if (scenario === "reuse-config") {
    assert.equal(events.filter((e) => e.event === "edit").length, 1);
    assert.equal(events.find((e) => e.event === "stop").reason, "exhausted");
  }
  if (scenario === "wrong-provider" || scenario.startsWith("guard-")) {
    const admitted = scenario === "guard-normal" || scenario === "guard-split";
    const close = events.find((e) => e.event === "close");
    assert.equal(close.exit, admitted ? 0 : 76);
    assert.equal(close.answers, admitted ? 1 : 0);
  }
  if (scenario === "turn-limit" || scenario === "tool-limit" || scenario === "edit-limit") {
    const close = events.find((e) => e.event === "close");
    assert.equal(close.exit, scenario === "turn-limit" ? 75 : 74);
    assert.equal(close.calls, 1);
  }
  if (scenario === "edit-limit") assert.deepEqual(JSON.parse(read("active/files.json")), baseline);
  if (scenario === "ambiguous" || scenario === "stale")
    assert.equal(events.find((e) => e.event === "close").calls, 3);
  if (scenario === "outside" || scenario === "protected")
    assert.deepEqual(JSON.parse(read("stop-requested/files.json")), baseline);
  if (scenario === "loss-on-retry") {
    assert.ok(events.some((e) => e.event === "close" && e.attempt === 1 && e.signal === "SIGKILL"));
    assert.ok(events.filter((e) => e.event === "edit").every((e) => e.attempt === 2));
  }
  if (scenario === "extra" || scenario === "stop-at-verification")
    assert.ok(events.some((e) => e.event === "verification" && e.passed));
  const starts = events.filter((e) => e.event === "start");
  assert.equal(starts.length, result.attempts, diagnostics);
  const closes = events.filter((e) => e.event === "close");
  assert.equal(closes.reduce((n, e) => n + e.admissions, 0), result.requests);
  if (scenario === "public-timeout") {
    assert.partialDeepStrictEqual(closes[0], { calls: 3, retries: 0, terminal: "stop" });
    assert.ok(events.some((e) => e.event === "verification" && e.passed));
  }
  if (scenario === "public-failure") {
    assert.partialDeepStrictEqual(closes[0], { calls: 2, signal: "SIGKILL" });
    assert.ok(!events.some((e) => e.event === "verification"));
  }
  if (scenario === "retry" || scenario === "persistent") assert.equal(closes[0].retries, 1);
  if (scenario === "two-episodes") {
    assert.equal(closes[0].admissions, 3);
    assert.equal(events.filter((e) => e.event === "edit").length, 1);
  }
  if (scenario === "retry-replacement") {
    assert.deepEqual(closes.map((e) => [e.retries, e.admissions]), [[1, 2], [0, 1]]);
    assert.equal(closes[1].terminal, "error");
  }
  if (scenario === "lost-reply")
    assert.partialDeepStrictEqual(closes[0], { signal: "SIGKILL", lostReply: true, calls: 2 });
  if (scenario === "backoff" || scenario === "backoff-session") {
    const exit = scenario === "backoff" ? { signal: "SIGKILL" } : { exit: 0 };
    assert.partialDeepStrictEqual(closes[0], { ...exit, retries: 1, admissions: 1, terminal: "error" });
  }
  if (scenario.startsWith("check-") || scenario === "verify-stop") {
    assert.ok(existsSync(join(root, "cancelled")), "Check must finish abort cleanup before closure");
    if (scenario === "check-loss") {
      assert.equal(closes[0].signal, "SIGKILL");
      assert.equal(starts[1].hash, events.find((e) => e.event === "edit").hash);
    } else assert.ok(!events.some((e) => e.event === "verification"));
  }
  if (scenario === "session-before-admission" || scenario === "session-in-request" || scenario === "multi-session") {
    const edits = events.filter((e) => e.event === "edit");
    assert.partialDeepStrictEqual(closes[0], {
      exit: 0, settled: false, answers: 1, admissions: scenario === "session-before-admission" ? 1 : 2,
    });
    assert.equal(starts.length, 2, "A lost session must resume from its saved edit");
    assert.equal(starts[1].hash, edits[0].hash);
    if (scenario !== "multi-session") assert.deepEqual(edits.map((e) => e.attempt), [1, 2]);
  }
  const lifecycle = events.filter((e) => ["start", "close"].includes(e.event));
  assert.deepEqual(lifecycle.map((e) => [e.event, e.attempt]),
    starts.flatMap((_, i) => [["start", i + 1], ["close", i + 1]]));
  const stopped = events.findIndex((e) => e.event === "stop");
  if (stopped >= 0) assert.ok(events.slice(stopped + 1).every((e) => e.event === "close"));
  assert.equal(existsSync(join(root, "awaiting-review")), result.outcome === "awaiting review");
  if (result.outcome === "awaiting review") {
    assert.deepEqual(readdirSync(join(root, "awaiting-review")), ["files.json"]);
    const retained = read("awaiting-review/files.json");
    const verification = events.find((e) => e.event === "verification");
    assert.equal(verification.hash, createHash("sha256").update(retained).digest("hex"));
    const multi = scenario.startsWith("multi");
    assert.deepEqual(JSON.parse(retained), {
      ...baseline, "cap.mjs": "export const cap = n => Math.min(4, Math.max(0, n));\n",
      "state.txt": multi ? "ready" : "pending",
    });
    if (multi) assert.equal(read("checked"), "ready");
    assert.equal(events.filter((e) => e.event === "edit").length, multi ? 3 : 2);
  }
  return result;
}

async function run(scenario: string) {
  const root = mkdtempSync(temporary + "/shift-");
  const active = join(root, "active");
  const fixture = join(root, "test");
  try {
    mkdirSync(fixture);
    for (const name of ["worker.ts", "parent.ts", "verify.mjs"])
      cpSync(join(import.meta.dirname, name), join(fixture, name));
    for (const name of ["supervisor.ts", "worker.ts"])
      cpSync(join(import.meta.dirname, "..", name), join(root, name));
    if (scenario.startsWith("sdk-")) {
      cpSync(join(import.meta.dirname, "../sdk.ts"), join(root, "sdk.ts"));
      cpSync(join(import.meta.dirname, "transport.mjs"), join(fixture, "transport.mjs"));
      if (scenario === "sdk-unguarded") {
        // Keep every tool, but omit the admission hook from this disposable worker copy.
        const path = join(root, "worker.ts");
        const source = readFileSync(path, "utf8");
        assert.match(source, /before_provider_request/);
        writeFileSync(path, source.replace("before_provider_request", "unused"));
      }
      symlinkSync(join(pi, "../.."), join(root, "node_modules"));
      // Only the account-id field is parsed before Pi builds the guarded payload.
      const claims = { "https://api.openai.com/auth": { chatgpt_account_id: "synthetic-account" } };
      const access = "synthetic-header." + Buffer.from(JSON.stringify(claims)).toString("base64") + ".unsigned";
      const expires = Date.now() + (scenario === "sdk-expiring" ? 60_000 : 3_600_000);
      const other = { type: "api_key", key: "synthetic-unused" };
      const oauth = { type: "oauth", access, expires, refresh: "synthetic-refresh" };
      writeFileSync(join(fixture, "auth.json"),
        JSON.stringify({ other, "openai-codex": scenario === "sdk-key" ? other : oauth }));
    }
    mkdirSync(active);
    writeFileSync(join(active, "files.json"), JSON.stringify(baseline));
    if (scenario === "claimed") mkdirSync(join(root, "claimed"));
    const agent = join(root, "agent");
    mkdirSync(agent);
    const end = Date.now() + (scenario === "expire" ? 3000 : 12000);
    const profile = `(version 1)(allow default)(deny network*)
      (deny file-read* (subpath "/Users") (subpath "/Volumes"))
      (allow file-read-metadata (subpath "/Users"))
      (allow file-read* (subpath ${JSON.stringify(join(pi, "../.."))}))
      (deny file-write*)(allow file-write* (subpath "${root}") (literal "/dev/null"))`;
    const [program, prefix] = isolate(profile, { children: [], read: [join(pi, "../..")], write: [root] }, process.execPath);
    const parent = spawn(program, [...prefix, join(fixture, "parent.ts")], {
      cwd: root, stdio: ["ignore", "pipe", "pipe"], detached: true,
      env: {
        HOME: root, TMPDIR: root, PI_CODING_AGENT_DIR: agent, PI_SKIP_VERSION_CHECK: "1",
        PATH: "/usr/bin:/bin", END: String(end), FIXTURE: fixture, SCENARIO: scenario, PI_PACKAGE: pi,
      },
    });
    let diagnostics = "";
    for (const stream of [parent.stdout, parent.stderr])
      stream.on("data", (data) => { diagnostics += data; });
    const closed = once(parent, "close");
    const timeout = setTimeout(() => { if (parent.pid) process.kill(-parent.pid, "SIGKILL"); }, 15000);
    try {
      await intervene(scenario, root, parent);
      const [exit] = await closed;
      assert.equal(exit, 0, diagnostics);
      return inspect(scenario, root, diagnostics);
    } finally {
      clearTimeout(timeout);
      if (parent.pid && parent.exitCode === null && !parent.signalCode) {
        process.kill(-parent.pid, "SIGKILL");
        await closed;
      }
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

for (const [scenario, outcome, attempts, requests] of [
  ["sdk-preflight", "hold", 1, 1],
  ["sdk-expiring", "hold", 1, 0],
  ["sdk-key", "hold", 1, 0],
  ["sdk-unguarded", "hold", 1, 0],
  ["sdk-repair", "awaiting review", 1, 4],
  ["sdk-empty", "hold", 1, 4],
  ["sdk-recovery", "awaiting review", 2, 5],
  ["sdk-retry", "hold", 1, 4],
  ["normal", "awaiting review", 1, 3],
  ["blank-reply", "hold", 1, 3],
  ["reuse-config", "exhausted", 1, 1],
  ["multi", "awaiting review", 1, 7],
  ["multi-session", "awaiting review", 2, 7],
  ["outside", "outside scope", 1, 1],
  ["protected", "outside scope", 1, 1],
  ["ambiguous", "awaiting review", 1, 4],
  ["stale", "awaiting review", 1, 4],
  ["edit-limit", "hold", 1, 2],
  ["wrong-provider", "hold", 1, 0],
  ["turn-limit", "hold", 1, 1],
  ["tool-limit", "hold", 1, 2],
  ["attempt-expiry", "expired", 1, 1],
  ["no-replacement", "hold", 1, 1],
  ["crash", "awaiting review", 2, 3],
  ["session", "awaiting review", 2, 3],
  ["session-before-admission", "awaiting review", 2, 3],
  ["session-in-request", "awaiting review", 2, 4],
  ["exit-before-request", "hold", 1, 0],
  ["retry", "awaiting review", 1, 4],
  ["two-episodes", "exhausted", 1, 3],
  ["retry-replacement", "hold", 2, 3],
  ["persistent", "hold", 1, 2],
  ["denied", "hold", 1, 1],
  ["repeat", "hold", 2, 2],
  ["incorrect", "hold", 1, 2],
  ["stop", "owner stop", 1, 1],
  ["race", "owner stop", 1, 1],
  ["drift", "checkpoint changed", 1, 1],
  ["expire", "expired", 1, 1],
  ["budget", "exhausted", 2, 2],
  ["abort", "worker abort", 1, 1],
  ["parent-abort", "parent abort", 1, 1],
  ["retry-budget", "exhausted", 1, 2],
  ["missing", "control failure", 1, 1],
  ["stop-at-verification", "owner stop", 1, 3],
  ["prestop", "owner stop", 0, 0],
  ["extra", "hold", 1, 3],
  ["extra-on-crash", "hold", 1, 1],
  ["incomplete", "hold", 1, 3],
  ["link", "checkpoint changed", 1, 3],
  ["loss-on-retry", "awaiting review", 2, 5],
  ["backoff", "awaiting review", 2, 4],
  ["backoff-session", "awaiting review", 2, 4],
  ["public-timeout", "awaiting review", 1, 4],
  ["public-failure", "control failure", 1, 2],
  ["verify-timeout", "hold", 1, 3],
  ["replay-failure", "hold", 1, 3],
  ["replay-mismatch", "hold", 1, 3],
  ["check-loss", "awaiting review", 2, 4],
  ["lost-reply", "awaiting review", 2, 4],
  ["check-stop", "owner stop", 1, 2],
  ["check-expiry", "expired", 1, 2],
  ["verify-stop", "owner stop", 1, 3],
] as const) {
  test(`${scenario}: ${outcome} after ${attempts} attempt(s)`, async () => {
    assert.deepEqual(await run(scenario), { outcome, attempts, requests });
  });
}

for (const probe of ["normal", "split", "missing", "other", "extra", "route", "mismatch", "effort",
  "payload-effort", "key", "paid", "broken"]) {
  const requests = probe === "normal" || probe === "split" ? 1 : 0;
  test(`guard-${probe}: ${requests ? "admit" : "reject"} synthetic payload`, async () => {
    // Even an admitted probe cannot pass independent verification without an edit.
    assert.deepEqual(await run("guard-" + probe), { outcome: "hold", attempts: 1, requests });
  });
}

for (const scenario of ["claimed", "preabort"]) {
  test(`${scenario}: block before launch`, async () => {
    assert.equal(await run(scenario), "blocked");
  });
}
