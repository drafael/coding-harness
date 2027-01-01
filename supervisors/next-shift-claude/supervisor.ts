// One offline assignment. Only the trusted parent can publish a proposed snapshot.
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync,
  renameSync, rmSync, writeFileSync,
} from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join } from "node:path";
import { createInterface } from "node:readline";

type Files = Readonly<Record<string, string>>;
interface Shift {
  directory: string;
  claude: string;
  files: Files;
  editable: readonly string[];
  prompt: string;
  deadline: number;
  attempts: 1 | 2;
  requests: number;
  // Synthetic assistant text or a simulated HTTP status. Never call a live provider.
  fixture: (request: unknown, signal: AbortSignal) => Promise<string | number>;
  check: (files: Files, signal: AbortSignal) => Promise<string>;
  verify: (files: Files, signal: AbortSignal) => Promise<boolean>;
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function textMap(value: unknown): value is Files {
  return object(value) && Object.values(value).every((entry) => typeof entry === "string");
}

const model = "claude-sonnet-4-6";

function sandbox(binary: string, home: string, port: number) {
  return `(version 1)(allow default)
    (deny network*)(allow network-outbound (remote ip "localhost:${port}"))
    (deny file-read* (subpath "/Users")(subpath "/Volumes")(subpath "/private/tmp")(subpath "/private/var/folders"))
    (allow file-read* (literal "${binary}"))
    (deny file-write*)(allow file-read* file-write* (subpath "${home}")(literal "/dev/null"))
    (deny process-fork)(deny mach-lookup (global-name "com.apple.securityd")(global-name "com.apple.securityd.xpc"))`;
}

function reply(res: ServerResponse, id: string, text: string) {
  const usage = { input_tokens: 8, output_tokens: 2 };
  res.writeHead(200, { "content-type": "text/event-stream" });
  for (const event of [
    { type: "message_start", message: { type: "message", role: "assistant", id, model, content: [], stop_reason: null, usage } },
    { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage },
    { type: "message_stop" },
  ]) res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  res.end();
}

export async function runShift(input: Shift, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  const shift = { ...input };
  const root = realpathSync(shift.directory);
  const binary = realpathSync(shift.claude);
  if (!/^\/[\w./-]+$/.test(binary)) throw new Error("Expected a simple native binary path");
  if (process.platform !== "darwin" || !/^\/private\/tmp\/[\w.-]+$/.test(root) || (lstatSync(root).mode & 0o077))
    throw new Error("Expected a private macOS temporary directory");
  if (![1, 2].includes(shift.attempts) || ![shift.deadline, shift.requests].every((n) => Number.isSafeInteger(n) && n > 0))
    throw new Error("Invalid limits");
  let files: Files = Object.freeze({ ...shift.files });
  const editable = new Set(shift.editable);
  if (!textMap(files) || shift.editable.some((f) => !Object.hasOwn(files, f)))
    throw new Error("Invalid file scope");
  const active = join(root, "active");
  const snapshot = join(active, "files.json");
  const requested = join(root, "stop-requested");
  const original = lstatSync(active);
  if (!original.isDirectory() || readdirSync(root).some((name) => name !== "active"))
    throw new Error("Expected a fresh run directory");
  const mode = lstatSync(snapshot).mode;
  let bytes = JSON.stringify(files);
  let version = 0;
  let attempts = 0;
  let requests = 0;
  let retried = false;
  let open = false;
  let reason: string | undefined;
  const stop = new AbortController();
  const record = (event: string, data: object = {}) => appendFileSync(join(root, "events"),
    JSON.stringify({ event, time: Date.now(), attempt: attempts, ...data }) + "\n");
  const hash = () => createHash("sha256").update(bytes).digest("hex");

  function hold(why: string) {
    if (reason) return;
    reason = why;
    try {
      if (existsSync(requested)) reason = "owner stop";
      else renameSync(active, requested);
    } catch { reason = "control failure"; }
    stop.abort();
  }

  function allowed() {
    if (reason) return false;
    try {
      if (signal.aborted || existsSync(requested)) hold("owner stop");
      else if (Date.now() >= shift.deadline) hold("expired");
      else {
        const dir = lstatSync(active);
        const file = lstatSync(snapshot);
        if (dir.ino !== original.ino || dir.mode !== original.mode || readdirSync(active).length !== 1 || !file.isFile() ||
            file.nlink !== 1 || file.mode !== mode || !readFileSync(snapshot).equals(Buffer.from(bytes))) hold("checkpoint changed");
      }
    } catch { hold("control failure"); }
    return !reason;
  }

  function publish(text: string) {
    let proposal: unknown;
    try { proposal = JSON.parse(text); }
    catch { return hold("invalid proposal"); }
    if (!object(proposal) || proposal.version !== version || !textMap(proposal.changes)) return hold("invalid proposal");
    if (Object.keys(proposal.changes).some((path) => !editable.has(path))) return hold("outside scope");
    const next = Object.freeze({ ...files, ...proposal.changes });
    const serialized = JSON.stringify(next);
    const staging = join(root, "pending");
    writeFileSync(staging, serialized, { flag: "wx", mode, flush: true });
    if (!allowed()) return;
    renameSync(staging, snapshot);
    files = next;
    bytes = serialized;
    record("checkpoint", { version: ++version, hash: hash() });
  }

  let feedback = "";
  let finished = false;

  async function attempt() {
    const home = join(root, `worker-${attempts + 1}`);
    mkdirSync(home, { mode: 0o700 });
    const key = randomUUID();
    const session = randomUUID();
    const life = new AbortController();
    const lifetime = AbortSignal.any([life.signal, stop.signal]);
    let serving: Promise<void> | undefined;
    let prompt = "";
    let initialized = Promise.withResolvers<void>();
    let dispatched = false;
    let echoed = false;
    let assistantMatched = false;
    let answer: string | undefined;
    let complete = false;

    async function respond(req: IncomingMessage, res: ServerResponse) {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      const body: unknown = JSON.parse(Buffer.concat(chunks).toString());
      // stdout and the loopback socket can become readable in either order.
      await initialized.promise;
      if (!allowed() || lifetime.aborted || res.destroyed) return;
      if (dispatched || !object(body) || body.model !== model || body.stream !== true || !Array.isArray(body.tools) ||
          body.tools.length || !Array.isArray(body.messages)) return hold("unexpected request");
      const last: unknown = body.messages.at(-1);
      if (!object(last) || last.role !== "user" || !Array.isArray(last.content) || last.content.length !== 1 ||
          last.content[0]?.type !== "text" || last.content[0].text !== prompt) return hold("prompt mismatch");
      if (requests >= shift.requests) return hold("request limit");
      dispatched = true;
      record("request", { count: ++requests });
      const lost = new AbortController();
      res.once("close", () => lost.abort());
      const result = await shift.fixture(body, AbortSignal.any([lost.signal, lifetime]));
      if (!allowed() || lifetime.aborted || res.destroyed) return;
      if (typeof result === "string") {
        if (!result.trim()) return hold("blank answer");
        answer = result;
        record("answer", { count: requests });
        reply(res, `msg_${requests}`, result);
        return;
      }
      if (![429, 502, 503, 504, 529].includes(result)) return hold("provider failure");
      if (retried || requests >= shift.requests) return hold("retry exhausted");
      retried = true;
      dispatched = false;
      record("retry", { status: result });
      res.writeHead(result, { "content-type": "application/json" });
      res.end('{"type":"error","error":{"type":"api_error","message":"fixture unavailable"}}');
    }

    const gateway = createServer((req, res) => {
      if (req.method !== "POST" || req.url !== "/v1/messages?beta=true" || req.headers["x-api-key"] !== key) {
        res.writeHead(403).end();
        return;
      }
      if (serving || complete) return hold("unexpected request");
      serving = respond(req, res).catch((error: unknown) => {
        if (!(error instanceof Error && error.name === "AbortError" && (res.destroyed || lifetime.aborted)))
          hold("fixture failure");
      }).finally(() => { serving = undefined; });
    });

    try {
      gateway.listen(0, "127.0.0.1");
      await once(gateway, "listening");
      gateway.on("error", () => hold("fixture failure"));
      const address = gateway.address();
      if (!address || typeof address === "string") throw new Error("Missing loopback address");
      if (!allowed()) return;
      const worker = spawn("/usr/bin/sandbox-exec", [
        "-p", sandbox(binary, home, address.port), binary, "-p", "--bare", "--model", model,
        "--tools", "", "--permission-mode", "dontAsk", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
        "--no-session-persistence", "--session-id", session, "--system-prompt", "Return only the requested JSON.",
        "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--replay-user-messages",
      ], {
        cwd: home, detached: true, stdio: ["pipe", "pipe", "ignore"],
        env: {
          PATH: "/usr/bin:/bin", HOME: home, TMPDIR: home, CLAUDE_CODE_TMPDIR: home, CLAUDE_CONFIG_DIR: join(home, "profile"),
          ANTHROPIC_API_KEY: key, ANTHROPIC_BASE_URL: `http://127.0.0.1:${address.port}`,
          CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", DISABLE_AUTOUPDATER: "1",
          CLAUDE_CODE_MAX_RETRIES: retried ? "0" : "1", CLAUDE_CODE_RETRY_WATCHDOG: "0",
        },
      });
      attempts++;
      open = true;
      const closed = new Promise<void>((resolve) => worker.once("close", () => resolve()));
      const kill = () => worker.kill("SIGKILL");
      stop.signal.addEventListener("abort", kill, { once: true });
      worker.once("error", () => hold("launch failed"));
      worker.once("exit", () => { life.abort(); initialized.resolve(); });
      worker.stdin.on("error", () => hold("input failure"));
      worker.stdout.on("error", () => hold("output failure"));

      function submit() {
        if (!allowed() || lifetime.aborted) return;
        if (requests >= shift.requests) return hold("request limit");
        if (prompt) initialized = Promise.withResolvers<void>();
        dispatched = echoed = assistantMatched = false;
        answer = undefined;
        prompt = shift.prompt + '\nReturn {"version":<current version>,"changes":{"<editable key>":"<complete text>"}}.\n' +
          JSON.stringify({ version, files, editable: [...editable], feedback });
        worker.stdin.write(JSON.stringify({ type: "user", session_id: session, message: { role: "user", content: prompt } }) + "\n");
      }

      try {
        record("start", { pid: worker.pid, hash: hash() });
        submit();
        for await (const line of createInterface({ input: worker.stdout })) {
          if (!allowed()) break;
          const event: unknown = JSON.parse(line);
          if (!object(event) || event.session_id !== session || complete) return hold("invalid session");
          const message = event.message;
          if (event.type === "system") {
            if (event.subtype === "init") {
              if (event.claude_code_version !== "2.1.358" || event.permissionMode !== "dontAsk" || event.model !== model ||
                  !Array.isArray(event.tools) || event.tools.length || !Array.isArray(event.mcp_servers) || event.mcp_servers.length)
                return hold("unexpected configuration");
              initialized.resolve();
            } else if (event.subtype !== "ui_invalidate" && event.subtype !== "api_retry") return hold("unexpected event");
          } else if (event.type === "user") {
            if (echoed || !object(message) || message.content !== prompt) return hold("prompt mismatch");
            echoed = true;
          } else if (event.type === "assistant") {
            if (assistantMatched || !answer || !object(message) || message.model !== model || message.id !== `msg_${requests}` ||
                !Array.isArray(message.content) || message.content.length !== 1 || message.content[0]?.type !== "text" ||
                message.content[0].text !== answer) return hold("answer mismatch");
            assistantMatched = true;
          } else if (event.type === "result") {
            if (!echoed || !assistantMatched || !answer || event.subtype !== "success" || event.is_error !== false ||
                event.stop_reason !== "end_turn" || event.terminal_reason !== "completed" || event.result !== answer ||
                event.num_turns !== 1 || event.queued_turn_count !== 0 || !Array.isArray(event.permission_denials) ||
                event.permission_denials.length) return hold("incomplete turn");
            publish(answer);
            if (!allowed()) return;
            try { feedback = await shift.check(files, stop.signal); }
            catch { return hold("check failure"); }
            if (typeof feedback !== "string") return hold("invalid feedback");
            if (feedback) submit();
            else { complete = true; worker.stdin.end(); }
          } else return hold("unexpected event");
        }
      } catch { hold("protocol failure"); }
      finally {
        if (reason) kill();
        await closed;
        life.abort();
        initialized.resolve();
        stop.signal.removeEventListener("abort", kill);
        if (worker.pid) {
          try { process.kill(-worker.pid, 0); throw new Error("Unconfirmed shutdown"); }
          catch (error) { if (!object(error) || error.code !== "ESRCH") throw error; }
        }
        open = false;
        record("close", { exit: worker.exitCode, signal: worker.signalCode, complete });
      }
      // Claude 2.1.358 handles SIGTERM itself and exits with 143. An owner stop
      // has already latched a reason, so neither kind of loss can override it.
      const lost = worker.signalCode === "SIGKILL" || worker.signalCode === "SIGTERM" ||
        worker.exitCode === 143 || worker.exitCode === 0;
      if (complete && worker.exitCode === 0) finished = true;
      else if (complete || !lost) hold("worker failure");
    } finally {
      const closing = new Promise<void>((resolve) => gateway.close(() => resolve()));
      gateway.closeAllConnections();
      await Promise.all([closing, serving]);
      if (!open) rmSync(home, { recursive: true });
    }
  }

  mkdirSync(join(root, "claimed"));
  const cancel = () => hold("owner stop");
  signal.addEventListener("abort", cancel, { once: true });
  const monitor = setInterval(allowed, 25);
  try {
    while (allowed() && !finished && attempts < shift.attempts && requests < shift.requests) {
      await attempt();
    }
    if (!finished) hold(requests >= shift.requests ? "request limit" : "loss limit");
    for (const event of ["verify", "replay"]) {
      if (!allowed()) break;
      const passed = await shift.verify(files, stop.signal) === true;
      record(event, { passed, hash: hash() });
      if (!passed) hold("verification failed");
    }
    if (allowed()) {
      renameSync(active, join(root, "awaiting-review"));
      reason = "awaiting review";
    }
  } catch (error) {
    hold("control failure");
    if (open) throw error;
  } finally {
    clearInterval(monitor);
    signal.removeEventListener("abort", cancel);
  }
  writeFileSync(join(root, "closed.json"), JSON.stringify({ outcome: reason, attempts, requests, retried, version }),
    { flag: "wx", flush: true });
  return reason ?? "hold";
}
