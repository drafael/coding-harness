// The trusted parent supplies the approved snapshot and checks, never the model.
import { spawn, type ChildProcess } from "node:child_process";
import {
  accessSync, appendFileSync, constants, existsSync, mkdirSync, readdirSync, readFileSync,
  renameSync, lstatSync, realpathSync, writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { createInterface } from "node:readline";

type Files = Readonly<Record<string, string>>;

interface Shift {
  directory: string;
  deadline: number;
  requests: number;
  attempts: 1 | 2;
  attemptMs: number;
  turns: number;
  tools: number;
  prompt: string;
  files: Files;
  editable: readonly string[];
  worker: (workspace: string, attempt: number) => { args: string[]; env: NodeJS.ProcessEnv; sandbox?: string | [string, string[]] };
  check: (files: Files, signal: AbortSignal) => Promise<string>;
  verify: (files: Files, signal: AbortSignal) => Promise<boolean>;
}

// Stage the trusted files beside a node_modules link to the reviewed Pi installation.
export function sdkWorker(authPath: string, mode: "preflight" | "live", sdk = import.meta.dirname): Shift["worker"] {
  const modules = join(sdk, "node_modules");
  const profile = realpathSync(authPath);
  return (cwd) => {
    // Bound Pi's ancestor discovery to this disposable workspace.
    mkdirSync(join(cwd, ".git"));
    return {
      args: [
        "--permission", "--allow-fs-read=" + modules, "--allow-fs-read=" + realpathSync(modules),
        "--allow-fs-read=" + profile,
        "--allow-fs-read=" + join(sdk, "worker.ts"),
        "--allow-fs-read=" + cwd, "--allow-fs-write=" + cwd,
        ...(mode === "live" ? ["--allow-net"] : []), join(sdk, "sdk.ts"),
      ],
      env: { PI_OFFLINE: "1", SHIFT_AUTH: profile, SHIFT_MODE: mode },
    };
  };
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function hasReplyText(message: Record<string, unknown>): boolean {
  // The SDK sends only a flag. Pi's JSON CLI emits the original content blocks.
  if ("hasText" in message) return message.hasText === true;
  return Array.isArray(message.content) && message.content.some((part: unknown) =>
    object(part) && part.type === "text" && typeof part.text === "string" && part.text.trim().length > 0);
}

export function prepareShift(input: Shift): (signal: AbortSignal) => Promise<string> {
  if (process.platform !== "darwin" && process.platform !== "linux")
    throw new Error("Requires macOS or Linux (including qualified WSL2)");
  const shift = Object.freeze({ ...input });
  const root = shift.directory;
  const active = join(root, "active");
  const checkpoint = join(active, "files.json");
  const requested = join(root, "stop-requested");
  const record = (event: string, data: object = {}) =>
    appendFileSync(join(root, "events"), JSON.stringify({ event, time: Date.now(), ...data }) + "\n");
  const identity = lstatSync(active).ino;
  const mode = lstatSync(checkpoint).mode;
  const limits = [shift.deadline, shift.requests, shift.attemptMs, shift.turns, shift.tools];
  if (!limits.every((n) => Number.isSafeInteger(n) && n > 0) || ![1, 2].includes(shift.attempts))
    throw new Error("Invalid shift limits");
  let files: Files = Object.freeze({ ...shift.files });
  const editable = new Set(shift.editable);
  if (Object.values(files).some((value) => typeof value !== "string") ||
      shift.editable.some((file) => !Object.hasOwn(files, file))) throw new Error("Invalid file scope");
  let snapshot = JSON.stringify(files);
  const digest = () => createHash("sha256").update(snapshot).digest("hex");
  let cutoff = shift.deadline;
  let admissions = 0;
  let calls = 0;
  let child: ChildProcess | undefined;
  let stopped: string | undefined;
  let attempts = 0;
  let requests = 0;
  let retryUsed = false;
  let closed = false;
  const cancellation = new AbortController();

  function stop(reason: string) {
    if (closed || stopped) return;
    stopped = reason;
    try {
      if (existsSync(requested)) stopped = "owner stop";
      else renameSync(active, requested);
      record("stop", { reason: stopped });
    } catch {
      stopped = "control failure";
    } finally {
      child?.kill("SIGKILL");
      cancellation.abort();
    }
  }

  function allowed(): boolean {
    if (stopped || closed) return false;
    try {
      if (existsSync(requested)) stop("owner stop");
      else if (Date.now() >= cutoff) stop("expired");
      else {
        accessSync(root, constants.W_OK | constants.X_OK);
        const directory = lstatSync(active);
        const file = lstatSync(checkpoint);
        if (!directory.isDirectory() || directory.ino !== identity ||
            !file.isFile() || file.nlink !== 1 || file.mode !== mode ||
            !readFileSync(checkpoint).equals(Buffer.from(snapshot))) {
          stop("checkpoint changed");
        }
      }
    } catch {
      stop("control failure");
    }
    return !stopped;
  }

  // Outside an attempt, the active directory must contain only the approved file.
  function checkpointReady(): boolean {
    if (!allowed()) return false;
    const entries = readdirSync(active);
    return entries.length === 1 && entries[0] === "files.json";
  }

  function repositoryTool(message: unknown, signal: AbortSignal): string | Promise<string> | void {
    if (!object(message) || !object(message.args)) return stop("invalid tool");
    const { name, args } = message;
    if (name === "repo_list") return Object.keys(files).join("\n");
    if (name === "repo_test") return shift.check(files, signal);
    const { file, oldText, newText } = args;
    // File names are keys in a fixed snapshot, never worker-provided filesystem paths.
    if (typeof file !== "string" || !Object.hasOwn(files, file)) return stop("outside scope");
    const before = files[file];
    if (name === "repo_read") return before;
    if (name !== "repo_edit" || !editable.has(file)) return stop("outside scope");
    if (typeof oldText !== "string" || !oldText || typeof newText !== "string") return stop("invalid edit");
    const index = before.indexOf(oldText);
    if (index < 0 || index !== before.lastIndexOf(oldText))
      return "No edit applied: oldText must match exactly once. Read the file and try again.";

    const after = before.slice(0, index) + newText + before.slice(index + oldText.length);
    const next = Object.freeze({ ...files, [file]: after });
    const bytes = JSON.stringify(next);
    const staging = join(active, "pending");
    writeFileSync(staging, bytes, { flag: "wx", mode, flush: true });
    if (!allowed()) return;
    renameSync(staging, checkpoint);
    files = next;
    snapshot = bytes;
    record("edit", { attempt: attempts, file, hash: digest() });
    return "Edited " + file;
  }

  function handle(message: unknown, signal: AbortSignal) {
    if (message === "request") {
      if (requests >= shift.requests || admissions >= shift.turns) return stop("exhausted");
      admissions++;
      record("request", { count: ++requests });
      return "ok";
    }
    if (!admissions || ++calls > shift.tools) return stop("exhausted");
    return repositoryTool(message, signal);
  }

  async function observe(worker: ChildProcess) {
    let answers = 0;
    let retries = 0;
    let retryPending = false;
    let lostReply = false;
    let terminal = "";
    let hasText = false;
    let settled = false;
    let aborted = false;
    const lifetime = new AbortController();
    const signal = AbortSignal.any([cancellation.signal, lifetime.signal]);
    let inFlight: Promise<void> | undefined;

    async function respond(message: unknown) {
      const reply = await handle(message, signal);
      if (signal.aborted || !allowed()) return;
      if (typeof reply !== "string") return stop("invalid reply");
      // A failed send can be the first sign of a crash. Wait for the actual exit.
      worker.send(reply, (error) => { if (error) lostReply = true; });
    }

    const exited = new Promise<void>((resolve) => worker.once("close", () => resolve()));
    worker.on("error", () => stop("worker error"));
    worker.on("message", (message) => {
      if (signal.aborted || !allowed()) return;
      if (inFlight || lostReply) return stop("unexpected message");
      inFlight = respond(message).catch((error: unknown) => {
        if (!signal.aborted || !(error instanceof Error && error.name === "AbortError"))
          stop("control failure");
      }).finally(() => { inFlight = undefined; });
    });
    if (!worker.stdout) stop("missing output");
    else createInterface({ input: worker.stdout }).on("line", (line) => {
      try {
        const event: unknown = JSON.parse(line);
        if (!object(event) || typeof event.type !== "string") return stop("invalid events");
        if (event.type === "auto_retry_start") {
          // Pi resets its counter after a successful response. Our allowance spans the task.
          if (retryUsed) return stop("exhausted");
          retryUsed = true;
          retries++;
          retryPending = true;
        }
        if (event.type === "turn_start" || event.type === "auto_retry_end") retryPending = false;
        if (event.type === "turn_start") terminal = "";
        if (event.type === "message_end" && object(event.message) && event.message.role === "assistant") {
          answers++;
          const { stopReason } = event.message;
          if (typeof stopReason !== "string" || !stopReason) return stop("invalid events");
          terminal = stopReason;
          hasText = terminal === "stop" && hasReplyText(event.message);
          aborted ||= terminal === "aborted";
        }
        if (event.type === "agent_settled") {
          settled = true;
          aborted ||= event.aborted !== false;
        }
      } catch { stop("invalid events"); }
    });
    try { record("start", { attempt: attempts, pid: worker.pid, hash: digest(), cutoff }); }
    catch { stop("control failure"); }
    await exited;
    // A public check belongs to this attempt. Drain it before inspecting or reusing files.
    lifetime.abort();
    await inFlight;
    return { terminal, hasText, settled, aborted, answers, retries, retryPending, lostReply };
  }

  async function attempt(): Promise<string> {
    if (!checkpointReady()) return "hold";
    const cwd = join(active, "attempt-" + ++attempts);
    mkdirSync(cwd);
    const agent = join(cwd, "agent");
    mkdirSync(agent);
    mkdirSync(join(cwd, ".pi"));
    writeFileSync(join(cwd, ".pi/settings.json"), "{}");
    writeFileSync(join(agent, "settings.json"), JSON.stringify({
      transport: "sse", cacheWarming: "off", compaction: { enabled: false },
      retry: { enabled: !retryUsed, maxRetries: 1, baseDelayMs: 1000, maxAgentDelayMs: 3500, provider: { maxRetries: 0 } },
    }));
    const { args, env, sandbox } = shift.worker(cwd, attempts);
    const prompt = attempts === 1 ? shift.prompt :
      shift.prompt + "\nThe previous worker was interrupted. Inspect the reconciled files and finish the task.";
    admissions = calls = 0;
    cutoff = Math.min(shift.deadline, Date.now() + shift.attemptMs);
    if (!allowed()) return "hold";

    // Renaming active also invalidates the launch cwd, even before the next poll.
    const [program, prefix] = typeof sandbox === "string"
      ? ["/usr/bin/sandbox-exec", ["-p", sandbox, process.execPath]] as const
      : sandbox ?? [process.execPath, []];
    const worker = spawn(program, [...prefix, ...args, prompt], {
      cwd, detached: !!sandbox, stdio: ["ignore", "pipe", sandbox ? "ignore" : "inherit", "ipc"],
      env: {
        ...env, HOME: cwd, TMPDIR: cwd, PI_CODING_AGENT_DIR: agent, PI_SKIP_VERSION_CHECK: "1",
        SHIFT_TURNS: String(shift.turns), SHIFT_TOOLS: String(shift.tools),
        SHIFT_REQUESTS: String(shift.requests - requests),
        SHIFT_DEADLINE: String(shift.deadline), SHIFT_CUTOFF: String(cutoff),
      },
    });
    child = worker;
    const result = await observe(worker);
    // Sandboxed workers cannot fork. Do not certify closure or replace a surviving group.
    if (sandbox && worker.pid) {
      try { process.kill(-worker.pid, 0); throw new Error("Unconfirmed worker shutdown"); }
      catch (error) { if (!object(error) || error.code !== "ESRCH") throw error; }
    }
    child = undefined;
    const { terminal, settled, aborted, answers } = result;
    record("close", { attempt: attempts, exit: worker.exitCode, signal: worker.signalCode,
      ...result, admissions, calls });
    if (aborted) stop("worker abort");
    if (!allowed()) return "hold";

    cutoff = shift.deadline;
    renameSync(cwd, join(root, "attempt-" + attempts));
    if (!checkpointReady()) return "hold";
    // IPC admissions and stdout messages can arrive in either order. Compare only after close.
    // Only Pi's scheduled backoff distinguishes a recoverable error from a denial.
    const backoff = result.retryPending && terminal === "error" && admissions > 0 && admissions === answers;
    // After turn_start a session can end on either side of the next admission.
    const inTurn = !terminal && (admissions === answers || admissions === answers + 1);
    const interrupted = worker.exitCode === 0 && !settled && admissions > 0 &&
      (backoff || (terminal === "toolUse" && admissions === answers) || inTurn);
    const crash = worker.signalCode === "SIGKILL" && !settled && (terminal !== "error" || backoff);
    if ((crash || interrupted) && attempts < shift.attempts && requests < shift.requests) return attempt();
    if (result.lostReply || worker.exitCode !== 0 || !settled || terminal !== "stop" || !result.hasText ||
        !admissions || admissions !== answers) return "hold";
    const passed = (await shift.verify(files, cancellation.signal)) === true;
    if (stopped) return "hold";
    record("verification", { passed, hash: digest() });
    if (!checkpointReady() || !passed) return "hold";
    // The owner and verifier compete for the same directory. Only one rename wins.
    renameSync(active, join(root, "awaiting-review"));
    return "awaiting review";
  }

  return async function run(signal: AbortSignal) {
    signal.throwIfAborted();
    try { mkdirSync(join(root, "claimed")); }
    catch (cause) { throw new Error("Shift already claimed or unavailable", { cause }); }
    const abort = () => stop("parent abort");
    signal.addEventListener("abort", abort, { once: true });
    const monitor = setInterval(allowed, 50);
    let outcome = "hold";
    try {
      outcome = await attempt();
    } catch (error) {
      if (!stopped || !(error instanceof Error && error.name === "AbortError")) {
        stop("attempt failed");
        throw error;
      }
    } finally {
      signal.removeEventListener("abort", abort);
      clearInterval(monitor);
      closed = true;
      if (!child) writeFileSync(join(root, "closed.json"),
        JSON.stringify({ outcome: stopped ?? outcome, attempts, requests }), { flag: "wx", flush: true });
    }
    return stopped ?? outcome;
  };
}
