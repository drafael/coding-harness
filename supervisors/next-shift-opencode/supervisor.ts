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
import { setTimeout as pause } from "node:timers/promises";

type Files = Readonly<Record<string, string>>;
type Model = { providerID: string; id: string };
type Shift = {
  directory: string;
  opencode: string;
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

const pollMs = 35;
const restartNotice = "The server restarted while you were working. Continue from where you left off without repeating completed work.";
function expectedModel(value: unknown, model: Model) {
  return object(value) && value.providerID === model.providerID && value.id === model.id;
}

function settings(port: number, model: Model) {
  return JSON.stringify({
    model: `${model.providerID}/${model.id}`,
    providers: { [model.providerID]: {
      name: "Next Shift", env: ["LOOPBACK_KEY"], package: "@opencode/ai/providers/openai-compatible",
      settings: { baseURL: `http://127.0.0.1:${port}/v1` }, models: { [model.id]: { name: model.id } },
    } },
    permissions: [{ action: "*", resource: "*", effect: "deny" }],
    agents: { title: { disable: true }, summary: { disable: true } },
  });
}

function sandbox(root: string, home: string, work: string, port: number) {
  return `(version 1)(allow default)
    (deny network*)(allow network-outbound (remote ip "localhost:${port}"))
    (allow network-bind network-inbound (local ip "localhost:*"))
    (deny file-read* (subpath "/Users")(subpath "/Volumes")(subpath "/private/tmp")(subpath "/private/var/folders"))
    (allow file-read-metadata (literal "/private/tmp")(literal "${join(root, "..")}")(literal "${root}"))
    (deny file-write*)(allow file-read* (subpath "${work}"))
    (allow file-read* file-write* (subpath "${home}")(literal "/dev/null"))
    (deny process-fork)(deny mach-lookup (global-name "com.apple.securityd")(global-name "com.apple.securityd.xpc"))`;
}

function sendText(res: ServerResponse, text: string, sequence: number, model: Model) {
  const chunk = (delta: object, finish: string | null) => `data: ${JSON.stringify({
    id: `shift-${sequence}`, object: "chat.completion.chunk", created: 1, model: model.id,
    choices: [{ index: 0, delta, finish_reason: finish }],
  })}\n\n`;
  res.writeHead(200, { "Content-Type": "text/event-stream" });
  res.end(chunk({ role: "assistant", content: text }, null) + chunk({}, "stop") + "data: [DONE]\n\n");
}

export async function runShift(input: Shift, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  const shift = { ...input };
  const root = realpathSync(shift.directory);
  const binary = realpathSync(shift.opencode);
  const live = typeof shift.subscription === "function";
  if (live === (typeof shift.fixture === "function")) throw new Error("Expected one provider");
  const model = live ? { providerID: "shift", id: "gpt-6.2-sol" } : { providerID: "lab", id: "fixture" };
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
  const work = join(root, "work");
  const home = join(root, "service");
  const config = join(home, ".config/opencode/opencode.json");
  const registration = join(home, "state/opencode/service.json");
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

  let session: string | undefined;
  let pending: { id: string; text: string; answer?: string } | undefined;
  let feedback = "";
  let finished = false;
  let ready = false;
  let dispatched = false;
  let serving: Promise<void> | undefined;
  const key = randomUUID();

  async function attempt(port: number) {
    const profile = sandbox(root, home, work, port);
    if (!allowed()) return;
    const worker = spawn("/usr/bin/sandbox-exec", ["-p", profile, binary, "serve", "--service", "--hostname", "127.0.0.1", "--port", "0"], {
      cwd: work, detached: true, stdio: "ignore",
      env: {
        PATH: "/usr/bin:/bin", HOME: home, USERPROFILE: home, TMPDIR: home, OPENCODE_TEST_HOME: home,
        XDG_CONFIG_HOME: join(home, ".config"), XDG_STATE_HOME: join(home, "state"), XDG_CACHE_HOME: join(home, "cache"),
        XDG_DATA_HOME: join(home, "data"), OPENCODE_DB: join(home, "opencode.db"), LOOPBACK_KEY: key,
        OPENCODE_DISABLE_AUTOUPDATE: "1", OPENCODE_DISABLE_MODELS_FETCH: "1", OPENCODE_DISABLE_DEFAULT_PLUGINS: "1",
        OPENCODE_DISABLE_PROJECT_CONFIG: "1", OPENCODE_DISABLE_CLAUDE_CODE: "1", OPENCODE_DISABLE_FILEWATCHER: "1",
        OPENCODE_DISABLE_FFF: "1",
      },
    });
    open = true;
    attempts++;
    const closed = new Promise<void>((resolve) => worker.once("close", () => resolve()));
    const kill = () => worker.kill("SIGKILL");
    stop.signal.addEventListener("abort", kill, { once: true });
    const life = new AbortController();
    const lifetime = AbortSignal.any([life.signal, stop.signal]);
    worker.once("exit", () => { ready = false; life.abort(); });
    worker.once("error", () => hold("launch failed"));
    let endpoint = "";
    let authorization = "";
    let missing = false;

    async function api(path: string, body?: object): Promise<unknown> {
      while (allowed() && !lifetime.aborted) {
        const response = await fetch(endpoint + path, {
          method: body ? "POST" : "GET", headers: { authorization, "content-type": "application/json" },
          body: JSON.stringify(body), redirect: "error", signal: lifetime,
        });
        const result: unknown = await response.json();
        if (response.ok && object(result)) return result.data;
        if (!body && response.status === 503 && object(result) && result.code === "service_starting") {
          await pause(25, undefined, { signal: lifetime });
          continue;
        }
        if (!body && response.status === 404 && path === session && object(result) &&
            result._tag === "SessionNotFoundError" && path === `/api/session/${result.sessionID}`) missing = true;
        throw new Error("Service API failed");
      }
      throw new Error("Stopped");
    }

    try {
      record("start", { pid: worker.pid, hash: hash() });
      while (!lifetime.aborted && allowed()) {
        if (existsSync(registration)) {
          const info: unknown = JSON.parse(readFileSync(registration, "utf8"));
          if (object(info) && info.pid === worker.pid) {
            if (info.version !== "2.6.7" || typeof info.url !== "string" || !/^http:\/\/127\.0\.0\.1:\d+$/.test(info.url) ||
                typeof info.password !== "string" || !info.password) return hold("unexpected service");
            endpoint = info.url;
            authorization = "Basic " + Buffer.from(`opencode:${info.password}`).toString("base64");
            break;
          }
        }
        await pause(25, undefined, { signal: lifetime });
      }
      const sessions = await api("/api/session?limit=2");
      if (!Array.isArray(sessions) || sessions.length > 1 || (sessions.length && session !== `/api/session/${sessions[0]?.id}`))
        return hold("unexpected session");
      if (!session) {
        const created = await api("/api/session", { title: "Next Shift assignment", location: { directory: work }, model });
        if (!object(created) || typeof created.id !== "string" || !/^ses_[\w-]+$/.test(created.id)) return hold("invalid session");
        session = `/api/session/${created.id}`;
      }
      while (allowed() && !lifetime.aborted) {
        const state = await api(session);
        if (!object(state) || session !== `/api/session/${state.id}` || !expectedModel(state.model, model) ||
            !object(state.location) || state.location.directory !== work) return hold("session changed");
        if (state.outcome === "interrupted" || state.outcome === "failed") return hold("incomplete turn");
        if (!pending) {
          if (requests >= shift.requests) return hold("request limit");
          const text = `${shift.prompt}\nReturn only JSON: {"version":<current version>,"changes":{"<editable name>":"<complete text>"}}.\n` +
            JSON.stringify({ version, files, editable: [...editable], feedback });
          pending = { id: `msg_${randomUUID().replaceAll("-", "")}`, text };
          const sent = await api(session + "/prompt", pending);
          if (!object(sent) || sent.id !== pending.id || sent.sessionID !== state.id) return hold("prompt mismatch");
          record("prompt", { version });
          dispatched = false;
          ready = true;
          continue;
        }
        if (!ready) {
          // The managed service can resume a turn before registration. Release no response until
          // its latest saved user message agrees with the parent's outstanding prompt.
          const users = await api(session + "/message?type=user&order=desc&limit=1");
          if (!Array.isArray(users) || users[0]?.id !== pending.id || users[0]?.text !== pending.text)
            return hold("prompt mismatch");
          record("resume", { version });
          dispatched = false;
          ready = true;
        }
        if (state.outcome) {
          const messages = await api(session + "/message?order=desc");
          if (!Array.isArray(messages)) return hold("missing messages");
          const [idle, reply] = messages;
          const user = messages.find((m: unknown) => object(m) && m.type === "user");
          if (user?.id === pending.id && idle?.type === "idle") {
            if (state.outcome !== "succeeded" || idle.outcome !== "succeeded" || reply?.type !== "assistant" ||
                !expectedModel(reply.model, model) || reply.finish !== "stop" || reply.content?.length !== 1 ||
                reply.content[0].type !== "text" || !pending.answer || reply.content[0].text !== pending.answer ||
                user.text !== pending.text) return hold("incomplete turn");
            ready = false;
            if (!allowed()) return;
            publish(pending.answer);
            pending = undefined;
            if (!allowed()) return;
            try { feedback = await shift.check(files, stop.signal); }
            catch { return hold("check failure"); }
            if (typeof feedback !== "string") return hold("invalid feedback");
            if (!feedback) { finished = true; return; }
            continue;
          }
        }
        await pause(pollMs, undefined, { signal: lifetime });
      }
    } catch (error) {
      ready = false;
      // The socket can close just before Node reports the killed child. A transport error
      // alone never authorizes restarting the service or resubmitting a prompt.
      if (!lifetime.aborted && error instanceof TypeError && object(error.cause) &&
          ["UND_ERR_SOCKET", "ECONNRESET", "ECONNREFUSED"].includes(String(error.cause.code))) await pause(pollMs);
      if (!lifetime.aborted && !missing) hold("service failure");
    } finally {
      ready = false;
      life.abort();
      kill();
      await closed;
      stop.signal.removeEventListener("abort", kill);
      if (worker.pid) {
        try { process.kill(-worker.pid, 0); throw new Error("Unconfirmed shutdown"); }
        catch (error) { if (!object(error) || error.code !== "ESRCH") throw error; }
      }
      open = false;
      await serving;
      record("close", { exit: worker.exitCode, signal: worker.signalCode, missing, finished });
      if (!endpoint && !worker.signalCode && worker.exitCode !== 0) hold("service failed to start");
    }
    if (missing && allowed()) {
      // No native tools or external effects: the parent snapshot contains all accepted progress.
      session = undefined;
      pending = undefined;
    }
  }

  async function respond(req: IncomingMessage, res: ServerResponse) {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString());
    while (!ready && allowed() && !res.destroyed) await pause(15);
    if (!allowed() || res.destroyed) return;
    if (!pending || dispatched || !object(body) || body.model !== model.id || body.stream !== true ||
        body.tools !== undefined || !Array.isArray(body.messages)) return hold("unexpected request");
    const last = body.messages.at(-1);
    const prompt = object(last) && last.role === "user" && last.content === restartNotice && attempts === 2
      ? body.messages.at(-2) : last;
    if (!object(prompt) || prompt.role !== "user" || prompt.content !== pending.text) return hold("unexpected request");
    if (requests >= shift.requests) return hold("request limit");
    dispatched = true;
    pending.answer = undefined;
    record("request", { count: ++requests });
    const lost = new AbortController();
    res.once("close", () => lost.abort());
    const requestSignal = AbortSignal.any([lost.signal, stop.signal]);
    // Never relay the service's system messages, history or headers to the subscription.
    const result = shift.subscription ? await shift.subscription(pending.text, requestSignal) :
      await shift.fixture(body, requestSignal);
    if (!allowed() || res.destroyed) return;
    if (typeof result === "string") {
      if (!result.trim()) return hold("incomplete turn");
      pending.answer = result;
      record("answer", { count: requests });
      sendText(res, result, requests, model);
      return;
    }
    // A transient connection failure before headers uses the same native retry as HTTP 503.
    const status = live && result === 0 ? 503 : result;
    if (![429, 502, 503, 504].includes(status)) return hold("provider failure");
    if (retried || requests >= shift.requests) return hold("retry exhausted");
    retried = true;
    dispatched = false;
    record("retry", { status: result });
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end('{"error":{"type":"api_error","message":"provider unavailable"}}');
  }
  const gateway = createServer((req, res) => {
    if (req.method !== "POST" || req.url !== "/v1/chat/completions" || req.headers.authorization !== `Bearer ${key}`) {
      res.writeHead(403).end();
      return;
    }
    if (serving || !allowed()) return hold("unexpected request");
    serving = respond(req, res).catch((error: unknown) => {
      if (!(res.destroyed && error instanceof Error && error.name === "AbortError")) hold(live ? "subscription failure" : "fixture failure");
    }).finally(() => { serving = undefined; });
  });

  mkdirSync(join(root, "claimed"));
  mkdirSync(home, { mode: 0o700 });
  mkdirSync(work);
  const cancel = () => hold("owner stop");
  signal.addEventListener("abort", cancel, { once: true });
  const monitor = setInterval(allowed, 25);
  try {
    gateway.listen(0, "127.0.0.1");
    await once(gateway, "listening");
    gateway.on("error", () => hold("fixture failure"));
    const address = gateway.address();
    if (!address || typeof address === "string") throw new Error("Missing loopback address");
    mkdirSync(join(home, ".config/opencode"), { recursive: true });
    const policy = settings(address.port, model);
    writeFileSync(config, policy, { flag: "wx" });
    while (allowed() && !finished && attempts < shift.attempts && requests < shift.requests) {
      if (readFileSync(config, "utf8") !== policy) { hold("policy changed"); break; }
      await attempt(address.port);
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
    const closing = new Promise<void>((resolve) => gateway.close(() => resolve()));
    gateway.closeAllConnections();
    await Promise.all([closing, serving]);
    if (!open) {
      rmSync(home, { recursive: true });
      rmSync(work, { recursive: true });
    }
  }
  writeFileSync(join(root, "closed.json"), JSON.stringify({ outcome: reason, attempts, requests, retried, version }),
    { flag: "wx", flush: true });
  return reason ?? "hold";
}
