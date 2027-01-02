// Trusted caller for one approved standalone JavaScript assignment on macOS or Linux.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { isolate, platformFiles, validRoot } from "../platform.ts";
import { runShift } from "./supervisor.ts";

const node = realpathSync(process.execPath);
const transport = join(import.meta.dirname, "subscription.ts");
const hash = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const store = (path: string, data: unknown) => writeFileSync(path, JSON.stringify(data), { flag: "wx", flush: true });
const read = (path: string) => readFileSync(path, "utf8");

function object(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x);
}

function positive(x: unknown): number {
  assert(typeof x === "number" && Number.isSafeInteger(x) && x > 0);
  return x;
}

function assignment(input: unknown) {
  assert(object(input) && input.mode === "opencode-live" && Object.keys(input).length === 8);
  const { prompt, files, editable, control, cases } = input;
  assert(typeof prompt === "string" && prompt.trim() && object(files) && typeof editable === "string" &&
    editable.endsWith(".mjs") && Object.hasOwn(files, editable) && typeof control === "string" &&
    control.trim() && control !== files[editable] && Array.isArray(cases));
  const snapshot: Record<string, string> = Object.create(null);
  for (const [name, text] of Object.entries(files)) {
    assert(name.trim() && typeof text === "string");
    snapshot[name] = text;
  }
  const checks = cases.map((c: unknown) => {
    assert(object(c) && typeof c.id === "string" && /^[\w.-]+$/.test(c.id) && typeof c.public === "boolean" &&
      "input" in c && "expected" in c && Object.keys(c).length === 4);
    return { id: c.id, public: c.public, input: c.input, expected: JSON.stringify(c.expected) };
  });
  assert(checks.some(c => c.public) && checks.some(c => !c.public) && new Set(checks.map(c => c.id)).size === checks.length);
  const deadline = positive(input.deadline);
  assert(deadline > Date.now());
  return { prompt, files: snapshot, editable, control, checks, deadline, requests: positive(input.requests) };
}

// The candidate and credential reader never share a process, home, permissions or inputs.
async function isolated(cwd: string, args: string[], input: unknown, signal: AbortSignal,
  access: { auth: string; live: boolean } | { expected: string }) {
  const reader = "auth" in access;
  signal.throwIfAborted();
  const reads = reader ? [access.auth, transport, join(cwd, "active")] : [join(cwd, "candidate.mjs")];
  const metrics = join(cwd, "metrics");
  const online = reader && access.live;
  const profile = `(version 1)(allow default)(deny network*)
    ${online ? '(allow network-outbound (remote tcp "*:443") (remote udp "*:53") (remote tcp "*:53") (literal "/private/var/run/mDNSResponder"))' : ""}
    (deny process-fork)(deny signal)(allow signal (target self))
    (deny process-exec)(allow process-exec (literal "${node}"))
    (deny mach-lookup (global-name "com.apple.securityd"))
    (deny file-read* (subpath "/Users")(subpath "/Volumes")(subpath "/private/tmp")(subpath "/private/var/folders"))
    (allow file-read-metadata (subpath "/Users")(subpath "/private/tmp"))
    (allow file-read* (literal "${cwd}") ${reads.map(p => `(literal "${p}")`).join(" ")} ${reader ? `(literal "${cwd}/active/files.json")` : ""})
    (deny file-write*)(allow file-write* (literal "/dev/null") ${reader ? `(literal "${metrics}")` : ""})`;
  const [program, prefix] = isolate(profile, { read: reads, write: reader ? [metrics] : [], https: online }, node);
  const child = spawn(program, [...prefix, "--permission",
    ...reads.map(p => "--allow-fs-read=" + p), ...(reader ? ["--allow-fs-write=" + metrics] : []),
    ...(reader && access.live ? ["--allow-net"] : []), ...args], {
    cwd, detached: true, env: { HOME: cwd, TMPDIR: cwd }, stdio: ["pipe", "pipe", "ignore"],
    signal, timeout: reader ? 120_000 : 5000, killSignal: "SIGKILL",
  });
  let failure: Error | undefined;
  child.on("error", e => { failure = e; });
  child.stdin.on("error", e => { failure = e; });
  const closed = new Promise<void>(resolve => child.once("close", () => resolve()));
  const chunks: Buffer[] = [];
  // A candidate cannot make the parent buffer more than the expected output.
  let remaining = reader ? Infinity : Buffer.byteLength(access.expected);
  child.stdout.on("data", (chunk: Buffer) => {
    remaining -= chunk.length;
    if (remaining >= 0) chunks.push(chunk);
  });
  child.stdin.end(JSON.stringify(input));
  await closed;
  const pid = child.pid;
  if (pid) assert.throws(() => process.kill(-pid, 0), { code: "ESRCH" });
  signal.throwIfAborted();
  if (failure) throw failure;
  if (!reader && child.exitCode === 42) return undefined;
  assert(child.exitCode === 0);
  return remaining < 0 ? undefined : Buffer.concat(chunks).toString();
}

const evaluate = `import { readFileSync } from 'node:fs';
const input = JSON.parse(readFileSync(0, 'utf8'));
try {
  const fn = (await import('./candidate.mjs')).default;
  process.stdout.write(JSON.stringify(await fn(input)));
} catch { process.exitCode = 42; }`;

async function main() {
  process.umask(0o077);
  const [, , mode, root, expected] = process.argv;
  const live = mode === "run";
  assert(validRoot(root) && process.version.startsWith("v26.") && process.env.OPENCODE_BIN &&
    process.env.CODEX_AUTH);
  const opencode = realpathSync(process.env.OPENCODE_BIN);
  const auth = realpathSync(process.env.CODEX_AUTH);
  assert(!opencode.startsWith("/Users/") && auth === process.env.CODEX_AUTH &&
    (process.platform === "linux" || auth.startsWith("/Users/") || auth.startsWith("/private/tmp/")) && [node, transport, auth].every(p => /^\/[\w./-]+$/.test(p)));
  const raw = readFileSync(0);
  const task = assignment(JSON.parse(raw.toString()));
  const { ino, mtimeMs } = lstatSync(auth);
  const pins = { node, version: process.version, opencode, auth, ino, mtimeMs, root, task: hash(raw),
    hashes: [node, opencode, import.meta.filename, join(import.meta.dirname, "supervisor.ts"), transport, ...platformFiles]
      .map(file => hash(readFileSync(file))) };
  const digest = hash(JSON.stringify(pins));
  if (mode === "check") {
    assert(!existsSync(root));
    console.log(JSON.stringify({ digest, pins }));
    return;
  }
  assert((live || mode === "preflight") && expected === digest);
  if (!live) mkdirSync(root);
  const dir = lstatSync(root);
  assert(dir.isDirectory() && dir.uid === process.getuid?.() && !(dir.mode & 0o077));
  const proof = join(root, "preflight.json");
  const evidence = () => ["closed.json", "receipt.json", "controls.json", "metrics", "events"]
    .map(name => hash(readFileSync(join(root, "preflight", name))));
  if (live) assert.deepEqual(JSON.parse(read(proof)), { digest, admissions: 1, dispatches: 0, evidence: evidence() });
  const work = join(root, mode);
  const active = join(work, "active");
  const requested = join(work, "stop-requested");
  const start = Date.now();
  const until = Math.min(task.deadline, start + (live ? 1_200_000 : 90_000));
  assert(until > start);
  mkdirSync(work);
  mkdirSync(active);
  const inode = lstatSync(active).ino;
  store(join(active, "files.json"), task.files);
  const controller = new AbortController();
  const stop = () => {
    try { if (existsSync(active)) renameSync(active, requested); }
    catch { /* The supervisor also checks the signal and reconciles the directory. */ }
    controller.abort();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  const monitor = setInterval(() => { if (existsSync(requested) || Date.now() >= until) stop(); }, 25);
  async function failures(source: string, signal: AbortSignal, onlyPublic = false) {
    const failed = [];
    for (const c of task.checks) {
      if (onlyPublic && !c.public) continue;
      const cwd = mkdtempSync(join(work, "test-"));
      try {
        writeFileSync(join(cwd, "candidate.mjs"), source, { flag: "wx" });
        const out = await isolated(cwd, ["--input-type=module", "-e", evaluate], c.input, signal, { expected: c.expected });
        if (out !== c.expected) failed.push(c.id);
      } finally { rmSync(cwd, { recursive: true }); }
    }
    return failed;
  }
  try {
    if (!live) {
      const defects = await failures(task.files[task.editable], controller.signal);
      assert([true, false].every(pub => task.checks.some(c => c.public === pub && defects.includes(c.id))));
      assert.deepEqual(await failures(task.control, controller.signal), []);
      store(join(work, "controls.json"), { defects });
    }
    // From here the supervisor owns the stop rename, including its deliberate preflight refusal.
    clearInterval(monitor);
    let admissions = 0, answers = 0, verified = 0;
    const path = join(work, "metrics");
    const metrics = () => existsSync(path) ? read(path).trim().split("\n").map(line => JSON.parse(line)) : [];
    // A lost service can interrupt the reader before fetch, after headers or after usage.
    // Preserve that admission and all its metrics, but never count it as an answer.
    const interrupted: number[] = [];
    function reconciled() {
      const records = metrics();
      let count = 0;
      let cursor = 0;
      for (let n = 1; n <= admissions; n++) {
        if (records[cursor++]?.admission !== n) return false;
        const lost = interrupted.includes(n);
        if (lost && records[cursor]?.admission) continue;
        if (!records[cursor++]?.dispatch) return false;
        if (lost && records[cursor]?.admission) continue;
        const response = records[cursor++];
        if (response?.transient || [429, 502, 503, 504].includes(response?.status)) continue;
        if (response?.status !== 200) return false;
        if (lost && records[cursor]?.admission) continue;
        const usage = records[cursor++];
        if (![usage?.input, usage?.output, usage?.cached].every(Number.isSafeInteger)) return false;
        if (!lost) count++;
      }
      return answers > 0 && count === answers && cursor === records.length;
    }
    const outcome = await runShift({ directory: work, opencode, files: task.files, editable: [task.editable],
      prompt: task.prompt, attempts: live ? 2 : 1, deadline: until, requests: live ? task.requests : 1,
      async subscription(prompt, signal) {
        const snapshot = hash(readFileSync(join(active, "files.json")));
        admissions++;
        // Landlock grants writes to the metrics inode, never the containing directory.
        if (process.platform === "linux" && !live) writeFileSync(path, "", { flag: "wx" });
        if (live) appendFileSync(path, JSON.stringify({ admission: admissions }) + "\n", { flush: true });
        const result = await isolated(work, [transport, mode, auth],
          { prompt, deadline: task.deadline, until, inode, snapshot, ino, mtimeMs }, signal, { auth, live })
          .catch((error: unknown) => {
            if (signal.aborted && error === signal.reason) interrupted.push(admissions);
            throw error;
          });
        if (!live) return 403; // An intentional refusal after validating the first native request.
        assert(result);
        const value: unknown = JSON.parse(result);
        assert(typeof value === "number" || typeof value === "string");
        if (typeof value === "string") answers++;
        return value;
      },
      async check(files, signal) {
        const failed = await failures(files[task.editable], signal, true);
        return failed.length ? "Failed public checks: " + failed.join(", ") : "";
      },
      async verify(files, signal) {
        assert(reconciled());
        const failed = await failures(files[task.editable], signal);
        const verdict = { hash: hash(JSON.stringify(files)), tests: task.checks.map(c => c.id), failed };
        const initial = join(work, "initial.json");
        if (verified) assert.deepEqual(JSON.parse(read(initial)), verdict);
        store(verified++ ? join(work, "replay.json") : initial, verdict);
        return !failed.length;
      },
    }, controller.signal);
    const closed = JSON.parse(read(join(work, "closed.json")));
    const dispatches = metrics().filter(r => r.dispatch).length;
    const receipt = { outcome, digest, start, until, finished: Date.now(), admissions, dispatches, answers, interrupted };
    store(join(work, "receipt.json"), receipt);
    assert(outcome === closed.outcome && admissions === closed.requests && !controller.signal.aborted);
    if (!live) {
      assert(outcome === "provider failure" && admissions === 1 && answers === 0 && closed.attempts === 1);
      assert.deepEqual(metrics(), [{ preflight: true }]);
      store(proof, { digest, admissions, dispatches, evidence: evidence() });
    } else {
      assert(outcome === "awaiting review" && verified === 2 && reconciled() &&
        hash(readFileSync(join(work, "awaiting-review/files.json"))) === JSON.parse(read(join(work, "replay.json"))).hash);
    }
    console.log(JSON.stringify(receipt));
  } finally {
    clearInterval(monitor);
    process.off("SIGTERM", stop);
    process.off("SIGINT", stop);
  }
}

main().catch(() => { console.error("Hold: check the assignment, pins and phase evidence."); process.exitCode = 1; });
