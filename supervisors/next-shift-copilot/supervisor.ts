// One bounded assignment. Only the trusted parent can publish a proposed snapshot.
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
type Shift = {
  directory: string;
  copilot: string;
  files: Files;
  editable: readonly string[];
  prompt: string;
  deadline: number;
  attempts: 1 | 2;
  requests: number;
  check: (files: Files, signal: AbortSignal) => Promise<string>;
  verify: (files: Files, signal: AbortSignal) => Promise<boolean>;
} & (
  | { fixture: (request: unknown, signal: AbortSignal) => Promise<string | number>; subscription?: never }
  | { subscription: (prompt: string, signal: AbortSignal) => Promise<string | number>; fixture?: never }
);

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function textMap(value: unknown): value is Files {
  return object(value) && Object.values(value).every((entry) => typeof entry === "string");
}

function sandbox(root: string, home: string, port: number) {
  return `(version 1)(allow default)
    (deny network*)(allow network-outbound (remote ip "localhost:${port}"))
    (deny file-read* (subpath "/Users")(subpath "/Volumes")(subpath "/private/tmp")(subpath "/private/var/folders"))
    (allow file-read-metadata (literal "/private/tmp")(literal "${join(root, "..")}")(literal "${root}"))
    (deny file-write*)(allow file-read* file-write* (subpath "${home}")(literal "/dev/null"))
    (deny process-fork)(deny mach-lookup (global-name "com.apple.securityd")(global-name "com.apple.securityd.xpc"))`;
}

function sendText(res: ServerResponse, text: string, sequence: number, model: string) {
  const chunk = (delta: object, finish: string | null) => `data: ${JSON.stringify({
    id: `shift-${sequence}`, object: "chat.completion.chunk", created: 1, model,
    choices: [{ index: 0, delta, finish_reason: finish }],
  })}\n\n`;
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  res.end(chunk({ role: "assistant", content: text }, null) + chunk({}, "stop") + "data: [DONE]\n\n");
}

export async function runShift(input: Shift, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  const shift = { ...input };
  const root = realpathSync(shift.directory);
  const binary = realpathSync(shift.copilot);
  const live = typeof shift.subscription === "function";
  if (live === (typeof shift.fixture === "function")) throw new Error("Expected one provider");
  const model = live ? "gpt-6.2-sol" : "fixture";
  const rootPattern = live ? /^\/private\/tmp\/[\w.-]+\/(preflight|run)$/ : /^\/private\/tmp\/[\w.-]+$/;
  if (process.platform !== "darwin" || !rootPattern.test(root) || (lstatSync(root).mode & 0o077))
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
  if (!original.isDirectory() || readdirSync(root).some((name) =>
    name !== "active" && !(live && root.endsWith("/preflight") && name === "controls.json")))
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
    const life = new AbortController();
    const lifetime = AbortSignal.any([life.signal, stop.signal]);
    let serving: Promise<void> | undefined;
    type Method = "initialize" | "session/new" | "session/prompt" | "session/close";
    const rpc: { method: Method; id: number } = { method: "initialize", id: 0 };
    let session: string | undefined;
    let prompt = "";
    let dispatched = false;
    let answer: string | undefined;
    let replyId: string | undefined;
    let received = "";
    let complete = false;
    let missing = false;

    async function respond(req: IncomingMessage, res: ServerResponse) {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      const body: unknown = JSON.parse(Buffer.concat(chunks).toString());
      if (!allowed() || lifetime.aborted || res.destroyed) return;
      if (rpc.method !== "session/prompt" || dispatched || !object(body) || body.model !== model || body.stream !== true ||
          body.tools !== undefined || !Array.isArray(body.messages)) return hold("unexpected request");
      const last: unknown = body.messages.at(-1);
      // This release prefixes the user message with the current time.
      if (!object(last) || last.role !== "user" || typeof last.content !== "string" ||
          last.content.replace(/^<current_datetime>[^<\n]+<\/current_datetime>\n\n/, "") !== prompt)
        return hold("prompt mismatch");
      if (requests >= shift.requests) return hold("request limit");
      dispatched = true;
      record("request", { count: ++requests });
      const lost = new AbortController();
      res.once("close", () => lost.abort());
      const requestSignal = AbortSignal.any([lost.signal, lifetime]);
      // Send only the matched parent prompt, never Copilot's local instructions, headers or history.
      const result = shift.subscription ? await shift.subscription(prompt, requestSignal) :
        await shift.fixture(body, requestSignal);
      if (!allowed() || lifetime.aborted || res.destroyed) return;
      if (typeof result === "string") {
        if (!result.trim()) return hold("blank answer");
        answer = result;
        record("answer", { count: requests });
        sendText(res, result, requests, model);
        return;
      }
      // A transient failure before headers spends the same native retry as HTTP 503.
      const status = live && result === 0 ? 503 : result;
      if (![429, 502, 503, 504].includes(status)) return hold("provider failure");
      if (retried || requests >= shift.requests) return hold("retry exhausted");
      retried = true;
      dispatched = false;
      record("retry", { status: result });
      res.writeHead(status, { "content-type": "application/json" });
      res.end('{"error":{"type":"api_error","message":"provider unavailable"}}');
    }

    const gateway = createServer((req, res) => {
      if (req.method !== "POST" || req.url !== "/v1/chat/completions" || req.headers.authorization !== `Bearer ${key}`) {
        res.writeHead(403).end();
        return;
      }
      if (serving || complete) return hold("unexpected request");
      serving = respond(req, res).catch((error: unknown) => {
        if (!(error instanceof Error && error.name === "AbortError" && (res.destroyed || lifetime.aborted)))
          hold(live ? "subscription failure" : "fixture failure");
      }).finally(() => { serving = undefined; });
    });

    try {
      gateway.listen(0, "127.0.0.1");
      await once(gateway, "listening");
      gateway.on("error", () => hold(live ? "gateway failure" : "fixture failure"));
      const address = gateway.address();
      if (!address || typeof address === "string") throw new Error("Missing loopback address");
      if (!allowed()) return;
      const worker = spawn("/usr/bin/sandbox-exec", [
        "-p", sandbox(root, home, address.port), binary, "--acp", "--stdio", "--model", model,
        "--no-auto-update", "--disable-client-telemetry", "--no-custom-instructions", "--no-ask-user",
        "--disable-builtin-mcps", "--available-tools=", "--output-format", "json",
      ], {
        cwd: home, detached: true, stdio: ["pipe", "pipe", "ignore"],
        env: {
          PATH: "/usr/bin:/bin", HOME: home, TMPDIR: home, COPILOT_HOME: join(home, "profile"),
          COPILOT_PROVIDER_TYPE: "openai", COPILOT_PROVIDER_WIRE_API: "completions", COPILOT_PROVIDER_API_KEY: key,
          COPILOT_PROVIDER_BASE_URL: `http://127.0.0.1:${address.port}/v1`, COPILOT_ENABLE_INTERRUPTED_SESSION_RESTORE: "0",
        },
      });
      attempts++;
      open = true;
      const closed = new Promise<void>((resolve) => worker.once("close", () => resolve()));
      const kill = () => worker.kill("SIGKILL");
      stop.signal.addEventListener("abort", kill, { once: true });
      worker.once("error", () => hold("launch failed"));
      worker.once("exit", () => life.abort());
      worker.stdin.on("error", () => hold("input failure"));
      worker.stdout.on("error", () => hold("output failure"));

      function send(method: Method, params: object) {
        if (!allowed() || lifetime.aborted) return;
        rpc.method = method;
        worker.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: ++rpc.id, method, params }) + "\n");
      }

      function submit() {
        if (requests >= shift.requests) return hold("request limit");
        dispatched = false;
        answer = undefined;
        replyId = undefined;
        received = "";
        prompt = shift.prompt + '\nReturn only {"version":<current version>,"changes":{"<editable key>":"<complete text>"}}.\n' +
          JSON.stringify({ version, files, editable: [...editable], feedback });
        send("session/prompt", { sessionId: session, prompt: [{ type: "text", text: prompt }] });
      }

      function update(params: unknown) {
        if (!object(params) || !object(params.update) || typeof params.sessionId !== "string" || !params.sessionId ||
            (session && session !== params.sessionId)) return hold("invalid session");
        // Copilot can send available_commands_update before the session/new response.
        session ??= params.sessionId;
        const { sessionUpdate, content, messageId } = params.update;
        if (sessionUpdate === "agent_message_chunk") {
          if (rpc.method !== "session/prompt" || !object(content) || content.type !== "text" || typeof content.text !== "string")
            return hold("invalid message");
          // Copilot also streams an untagged retry notice as an assistant chunk.
          if (retried && !messageId && content.text === "Info: Request failed due to a transient API error. Retrying...") return;
          if (!answer || typeof messageId !== "string" || !messageId || (replyId && replyId !== messageId))
            return hold("unexpected message");
          replyId = messageId;
          received += content.text;
        } else if (sessionUpdate !== "available_commands_update" && sessionUpdate !== "config_option_update" &&
                   sessionUpdate !== "session_info_update" && sessionUpdate !== "usage_update") hold("unexpected update");
      }

      try {
        record("start", { pid: worker.pid, hash: hash() });
        send("initialize", { protocolVersion: 1, clientCapabilities: {} });
        for await (const line of createInterface({ input: worker.stdout })) {
          if (!allowed()) break;
          const event: unknown = JSON.parse(line);
          if (!object(event) || event.jsonrpc !== "2.0" || complete) return hold("invalid protocol");
          if (event.method === "session/update" && event.id === undefined) {
            update(event.params);
            continue;
          }
          if (event.id !== rpc.id || event.method !== undefined) return hold("unexpected RPC");
          const { result, error } = event;
          if (error !== undefined) {
            if (rpc.method !== "session/prompt" || result !== undefined || !object(error) || error.code !== -32602 ||
                error.message !== `Session ${session} not found`) return hold("RPC error");
            missing = true;
            break;
          }
          if (!object(result)) return hold("invalid result");
          if (rpc.method === "initialize") {
            const { agentInfo, agentCapabilities } = result;
            if (result.protocolVersion !== 1 || !object(agentInfo) || agentInfo.name !== "Copilot" ||
                agentInfo.version !== "1.0.129" || !object(agentCapabilities) || !object(agentCapabilities.sessionCapabilities) ||
                !object(agentCapabilities.sessionCapabilities.close)) return hold("unexpected configuration");
            send("session/new", { cwd: home, mcpServers: [] });
          } else if (rpc.method === "session/new") {
            if (typeof result.sessionId !== "string" || !result.sessionId || (session && session !== result.sessionId) ||
                !object(result.models) || result.models.currentModelId !== model) return hold("invalid session");
            session = result.sessionId;
            submit();
          } else if (rpc.method === "session/prompt") {
            if (result.stopReason !== "end_turn" || !answer || received !== answer) return hold("incomplete turn");
            publish(answer);
            if (!allowed()) return;
            try { feedback = await shift.check(files, stop.signal); }
            catch { return hold("check failure"); }
            if (typeof feedback !== "string") return hold("invalid feedback");
            if (feedback) { submit(); continue; }
            // Once the proposal passes, only shutdown and verification remain. Never reissue it.
            if (lifetime.aborted) return hold("worker failure");
            send("session/close", { sessionId: session });
          } else {
            complete = true;
            worker.stdin.end();
          }
        }
      } catch { hold("protocol failure"); }
      finally {
        life.abort();
        if (reason || missing) kill();
        await closed;
        stop.signal.removeEventListener("abort", kill);
        if (worker.pid) {
          try { process.kill(-worker.pid, 0); throw new Error("Unconfirmed shutdown"); }
          catch (error) { if (!object(error) || error.code !== "ESRCH") throw error; }
        }
        open = false;
        record("close", { exit: worker.exitCode, signal: worker.signalCode, complete, missing });
      }
      if (complete && worker.exitCode === 0) finished = true;
      else if (complete || rpc.method === "session/close" || (!missing && worker.exitCode !== 0 && worker.signalCode !== "SIGKILL"))
        hold("worker failure");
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
