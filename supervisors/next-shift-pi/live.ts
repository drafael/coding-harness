// Trusted macOS or Linux caller for one local, subscription-backed repair.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync,
  rmSync, symlinkSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { prepareMaven } from "./maven.ts";
import { isolate, platformFiles, validRoot } from "../platform.ts";
import { prepareShift, sdkWorker } from "./supervisor.ts";

const hash = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
const read = (file: string) => readFileSync(file, "utf8");
const store = (file: string, data: unknown) => writeFileSync(file, JSON.stringify(data), { flag: "wx", flush: true });
const binary = realpathSync(process.execPath);

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function positive(value: unknown): number {
  assert(typeof value === "number" && Number.isSafeInteger(value) && value > 0);
  return value;
}

function assignment(input: unknown, root: string, auth: string) {
  const keys = ["mode", "prompt", "files", "editable", "control", "cases", "deadline", "requests", "attemptMs", "turns", "tools", "maven"];
  assert(object(input) && input.mode === "pi-live" && Object.keys(input).every(key => keys.includes(key)));
  const { prompt, files, editable, control, cases } = input;
  assert(typeof prompt === "string" && prompt.trim() && !prompt.includes("\0"));
  assert(object(files) && typeof editable === "string" && Object.hasOwn(files, editable));
  const snapshot: Record<string, string> = Object.create(null);
  for (const [key, text] of Object.entries(files)) {
    assert(key.trim() && typeof text === "string");
    snapshot[key] = text;
  }
  assert(typeof control === "string" && control.trim() && control !== snapshot[editable]);
  const maven = "maven" in input ? prepareMaven(input.maven, editable, snapshot[editable], (path, capture) => {
    assert(!auth.startsWith(path + "/") && !root.startsWith(path + "/"));
    return treeDigest(path, capture);
  }) : undefined;
  assert(maven || editable.endsWith(".mjs"));
  assert(Array.isArray(cases));
  const checks = cases.map((c: unknown) => {
    assert(object(c) && typeof c.id === "string" && /^[\w.-]+$/.test(c.id) && typeof c.public === "boolean");
    assert("input" in c && "expected" in c && Object.keys(c).length === 4);
    const run = maven ? maven.plan(c.input, c.expected) : javascript(JSON.stringify(c.input), JSON.stringify(c.expected));
    return { id: c.id, public: c.public, run };
  });
  assert(checks.some(c => c.public) && checks.some(c => !c.public) && new Set(checks.map(c => c.id)).size === checks.length);
  const deadline = positive(input.deadline);
  assert(deadline > Date.now());
  return { prompt, files: snapshot, editable, control, checks, maven, deadline, requests: positive(input.requests),
    attemptMs: positive(input.attemptMs), turns: positive(input.turns), tools: positive(input.tools) };
}

type Task = ReturnType<typeof assignment>;

function treeDigest(directory: string, capture?: Map<string, Buffer>) {
  const entries: [string, string][] = [];
  function visit(dir: string) {
    for (const file of readdirSync(join(directory, dir), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) {
      const name = join(dir, file.name);
      const path = join(directory, name);
      if (file.isDirectory()) visit(name);
      else if (file.isSymbolicLink()) {
        assert(!capture && realpathSync(path).startsWith(directory + "/"));
        entries.push([name, "link:" + readlinkSync(path)]);
      } else {
        assert(file.isFile());
        const bytes = readFileSync(path);
        capture?.set(name, bytes);
        entries.push([name, hash(bytes)]);
      }
    }
  }
  visit("");
  return hash(JSON.stringify(entries));
}

function sandbox(reads: string, writes: string, network: boolean) {
  return `(version 1)(allow default)(deny network*)
    ${network ? '(allow network-outbound (remote tcp "*:443") (remote udp "*:53") (remote tcp "*:53") (literal "/private/var/run/mDNSResponder"))' : ""}
    (deny process-fork)(deny signal)(allow signal (target self))
    (deny process-exec)(allow process-exec (literal "${binary}"))
    (deny mach-lookup (global-name "com.apple.securityd"))
    (deny file-read* (subpath "/Users")(subpath "/Volumes")(subpath "/private/tmp")(subpath "/private/var/folders"))
    (allow file-read-metadata (subpath "/Users")(subpath "/private/tmp"))
    (allow file-read* ${reads})
    (deny file-write*)(allow file-write* (literal "/dev/null") ${writes})`;
}

// A candidate gets one input, never the expected result, other cases, credentials or project access.
const evaluate = `import { readFileSync } from 'node:fs';
const input = JSON.parse(readFileSync(0, 'utf8'));
try {
  const fn = (await import('./candidate.mjs')).default;
  process.stdout.write(JSON.stringify(await fn(input)));
} catch { process.exitCode = 42; }`;

function javascript(input: string, output: string) {
  return (root: string, source: string, signal: AbortSignal) => matches(root, source, input, output, signal);
}

async function matches(root: string, source: string, input: string, output: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const cwd = mkdtempSync(join(root, "probe-"));
  const path = join(cwd, "candidate.mjs");
  try {
    writeFileSync(path, source, { flag: "wx" });
    const [program, prefix] = isolate(sandbox(`(subpath "${cwd}")`, "", false), { read: [path] }, binary);
    const child = spawn(program, [...prefix, "--permission", "--allow-fs-read=" + path, "--input-type=module", "-e", evaluate], {
      cwd, detached: true, env: { HOME: cwd, TMPDIR: cwd }, stdio: ["pipe", "pipe", "ignore"],
      signal, timeout: 5000, killSignal: "SIGKILL",
    });
    let failure: Error | undefined;
    child.on("error", error => { failure = error; });
    child.stdin.on("error", error => { failure = error; });
    const closed = new Promise<void>(resolve => child.once("close", () => resolve()));
    child.stdin.end(input);
    const expected = Buffer.from(output);
    let offset = 0, equal = true;
    child.stdout.on("data", (chunk: Buffer) => {
      equal &&= expected.subarray(offset, offset + chunk.length).equals(chunk);
      offset += chunk.length;
    });
    await closed;
    const pid = child.pid;
    if (pid) assert.throws(() => process.kill(-pid, 0), { code: "ESRCH" });
    signal.throwIfAborted();
    if (failure) throw failure;
    assert(child.exitCode === 0 || child.exitCode === 42);
    return child.exitCode === 0 && equal && offset === expected.length;
  } finally { rmSync(cwd, { recursive: true }); }
}

async function failed(root: string, source: string, checks: Task["checks"], signal: AbortSignal) {
  const failures: string[] = [];
  for (const check of checks) if (!await check.run(root, source, signal)) failures.push(check.id);
  return failures;
}

function accounting(directory: string, preflight: boolean) {
  const rows = (path: string): Record<string, unknown>[] => read(path).trim().split("\n").map(line => {
    const row: unknown = JSON.parse(line);
    assert(object(row));
    return row;
  });
  const events = rows(join(directory, "events"));
  const closes = events.filter(e => e.event === "close");
  assert(closes.length >= 1 && closes.length <= (preflight ? 1 : 2));
  let dispatches = 0;
  for (const [i, close] of closes.entries()) {
    const file = join(directory, `attempt-${i + 1}`, "metrics");
    const metrics = existsSync(file) ? rows(file) : [];
    const admissions = metrics.filter(m => m.admission).length;
    const sends = metrics.filter(m => m.dispatch).length;
    assert(admissions === close.admissions && sends === (preflight ? 0 : admissions));
    assert(close.attempt === i + 1);
    if (i === closes.length - 1) {
      if (preflight) assert(close.exit === 72 && admissions === 1 && close.calls === 0 && close.answers === 0);
      else assert(close.exit === 0 && close.settled && close.hasText && close.terminal === "stop" &&
        close.answers === sends && metrics.findLast(m => m.status)?.status === 200);
    }
    dispatches += sends;
  }
  assert(events.filter(e => e.event === "request").length === (preflight ? 1 : dispatches));
  return dispatches;
}

async function main() {
  process.umask(0o077);
  const [mode, root, approved, ...extra] = process.argv.slice(2);
  assert(mode === "check" || mode === "preflight" || mode === "run");
  assert(extra.length === 0 && (mode === "check") === (approved === undefined));
  assert(process.version.startsWith("v26."));
  assert(validRoot(root) && (mode === "run") === existsSync(root));
  const { PI_PACKAGE, PI_AUTH } = process.env;
  assert(PI_PACKAGE && PI_AUTH);
  const pi = realpathSync(PI_PACKAGE);
  const modules = join(pi, "../..");
  assert(pi.endsWith("/node_modules/@earendil-works/pi-coding-agent") && JSON.parse(read(join(pi, "package.json"))).version === "1.12.0");
  assert([binary, modules, PI_AUTH].every(p => /^\/[\w./-]+$/.test(p)) && realpathSync(PI_AUTH) === PI_AUTH);
  const auth = lstatSync(PI_AUTH);
  assert(auth.isFile() && auth.nlink === 1 && auth.uid === process.getuid?.() && !(auth.mode & 0o077));
  const bytes = readFileSync(0);
  const task = assignment(JSON.parse(new TextDecoder("utf8", { fatal: true }).decode(bytes)), root, PI_AUTH);
  const sources = ["sdk.ts", "worker.ts"].map(name => ({ name, data: readFileSync(join(import.meta.dirname, name)) }));
  const pins = { platform: platformFiles.map(file => hash(readFileSync(file))), runtime: process.version, binary: hash(readFileSync(binary)), modules: treeDigest(modules),
    maven: task.maven?.pins, runner: hash(readFileSync(join(import.meta.dirname, "maven.ts"))),
    host: hash(readFileSync(import.meta.filename)), supervisor: hash(readFileSync(join(import.meta.dirname, "supervisor.ts"))),
    sdk: sources.map(file => hash(file.data)) };
  const digest = hash(JSON.stringify([root, binary, modules, PI_AUTH, hash(bytes), pins]));
  if (mode === "check") return console.log(JSON.stringify({ digest, pins }));
  assert(approved === digest && Date.now() < task.deadline);
  const preflight = mode === "preflight";
  const proof = join(root, "preflight.json");
  if (preflight) mkdirSync(root, { mode: 0o700 });
  const owner = lstatSync(root);
  assert(owner.isDirectory() && owner.uid === process.getuid?.() && !(owner.mode & 0o077));
  if (!preflight) {
    assert.deepEqual(readdirSync(root).sort(), ["preflight", "preflight.json"]);
    const dry = join(root, "preflight");
    assert.deepEqual(JSON.parse(read(proof)), { digest, dispatches: 0 });
    assert.deepEqual(JSON.parse(read(join(dry, "closed.json"))), { outcome: "hold", attempts: 1, requests: 1 });
    const receipt = JSON.parse(read(join(dry, "receipt.json")));
    assert(receipt.digest === digest && receipt.mode === "preflight" && receipt.dispatches === 0);
    assert.equal(accounting(dry, true), 0);
    assert.equal(read(join(dry, "active/files.json")), JSON.stringify(task.files));
    assert(!existsSync(join(dry, "stop-requested")));
  }
  const directory = join(root, mode);
  mkdirSync(directory);
  const sdk = join(directory, "sdk");
  mkdirSync(sdk);
  for (const file of sources) writeFileSync(join(sdk, file.name), file.data, { flag: "wx" });
  symlinkSync(modules, join(sdk, "node_modules"));
  const active = join(directory, "active");
  mkdirSync(active);
  store(join(active, "files.json"), task.files);
  const cancel = new AbortController();
  const stop = () => cancel.abort();
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  const start = Date.now();
  assert(start < task.deadline);
  const phaseMs = preflight && !task.maven ? 90_000 : 1_200_000;
  const timeout = setTimeout(stop, Math.min(task.deadline - start, phaseMs));
  const { files, editable, checks } = task;
  const publicCases = checks.filter(c => c.public);
  const sdkLaunch = sdkWorker(PI_AUTH, preflight ? "preflight" : "live", sdk);
  const deadline = preflight ? task.deadline : Math.min(task.deadline, start + 1_200_000);
  try {
    if (preflight) {
      // The supervisor's stop monitor only starts after these controls finish.
      const monitor = setInterval(() => { if (!existsSync(active)) stop(); }, 50);
      try {
        assert.deepEqual(await failed(directory, task.control, checks, cancel.signal), []);
        const defects = await failed(directory, files[editable], checks, cancel.signal);
        assert(checks.some(c => !c.public && defects.includes(c.id)) && publicCases.some(c => defects.includes(c.id)));
        store(join(directory, "controls.json"), { defects, tests: checks.length });
      } finally { clearInterval(monitor); }
    }
    const run = prepareShift({ directory, files, editable: [editable], prompt: task.prompt, deadline,
      requests: preflight ? 1 : task.requests, attempts: preflight ? 1 : 2,
      attemptMs: task.attemptMs, turns: task.turns, tools: task.tools,
      worker(cwd, attempt) {
        const launch = sdkLaunch(cwd, attempt);
        const reads = `(subpath "${modules}")(subpath "${sdk}")(subpath "${cwd}")(literal "${PI_AUTH}")`;
        const online = !preflight;
        const profile = sandbox(reads, `(subpath "${cwd}")`, online);
        return { ...launch, sandbox: isolate(profile, {
          read: [modules, sdk, PI_AUTH], write: [cwd], https: online,
        }, binary) };
      },
      async check(candidate, signal) {
        const errors = await failed(directory, candidate[editable], publicCases, signal);
        return errors.length ? "Failed: " + errors.join(", ") : "Public tests passed";
      },
      async verify(candidate, signal) {
        assert(!preflight);
        accounting(directory, false);
        const snapshot = JSON.stringify(candidate);
        for (const phase of ["initial", "replay"]) {
          assert(read(join(active, "files.json")) === snapshot);
          const failures = await failed(directory, candidate[editable], checks, signal);
          store(join(directory, phase + ".json"), { hash: hash(snapshot), tests: checks.map(c => c.id), failures });
          if (failures.length) return false;
        }
        return true;
      },
    });
    const outcome = await run(cancel.signal);
    const dispatches = accounting(directory, preflight);
    const closure = JSON.parse(read(join(directory, "closed.json")));
    assert(!cancel.signal.aborted && closure.outcome === outcome && Date.now() < deadline);
    if (preflight) {
      assert(outcome === "hold" && closure.requests === 1);
    } else {
      assert(outcome === "awaiting review" && closure.requests === dispatches && dispatches <= task.requests);
      const result = hash(readFileSync(join(directory, "awaiting-review/files.json")));
      for (const phase of ["initial", "replay"]) {
        assert.deepEqual(JSON.parse(read(join(directory, phase + ".json"))),
          { hash: result, tests: checks.map(c => c.id), failures: [] });
      }
    }
    const receipt = { mode, digest, start, deadline, finished: Date.now(), ...closure, dispatches };
    store(join(directory, "receipt.json"), receipt);
    if (preflight) store(proof, { digest, dispatches });
    console.log(JSON.stringify(receipt));
  } finally { clearTimeout(timeout); }
}

main().catch(() => {
  console.error("Hold: check the approved inputs, runtime, controls and closure records. Do not relaunch.");
  process.exitCode = 1;
});
