// The caller owns the snapshot, the provider boundary and independent verification.
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  appendFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync,
  renameSync, rmSync, writeFileSync,
} from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as pause } from "node:timers/promises";

type Files = Readonly<Record<string, string>>;
type Provider = (request: unknown, signal: AbortSignal) => Promise<string | number>;
type Shift = {
  directory: string;
  codex: string;
  prompt: string;
  files: Files;
  editable: readonly string[];
  deadline: number;
  attempts: 1 | 2;
  requests: number;
  tools: number;
  check: (files: Files, signal: AbortSignal) => Promise<string>;
  verify: (files: Files, signal: AbortSignal) => Promise<boolean>;
} & ({ fixture: Provider; subscription?: never } | { subscription: Provider; fixture?: never });

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function tool(name: string, description: string, fields: string[]) {
  const properties = Object.fromEntries(fields.map((key) => [key, { type: key === "version" ? "integer" : "string" }]));
  return { name, description, type: "function", inputSchema: {
    type: "object", properties, required: fields, additionalProperties: false,
  } };
}

const tools = [
  tool("repo_read", "Read file content and the current snapshot version.", ["file"]),
  tool("repo_edit", "Replace one unique match at the version just read.", ["file", "version", "oldText", "newText"]),
  tool("repo_test", "Run the public checks on the current snapshot.", []),
];

function configure(cwd: string, root: string, port: number, model: string) {
  writeFileSync(join(cwd, "config.toml"), `model = "${model}"
${model === "fixture" ? "" : 'model_reasoning_effort = "medium"'}
model_provider = "lab"
approval_policy = "never"
sandbox_mode = "read-only"
check_for_update_on_startup = false
[features]
unbounded_connection_retries = false
[model_providers.lab]
name = "Fixture"
base_url = "http://127.0.0.1:${port}/v1"
env_key = "FIXTURE_KEY"
wire_api = "responses"
request_max_retries = 0
stream_max_retries = 0
`);
  return `(version 1)(allow default)
    (deny network*)(allow network-outbound (remote ip "localhost:${port}"))
    (deny file-read* (subpath "/Users")(subpath "/Volumes")(subpath "/private/tmp")(subpath "/private/var/folders"))
    (deny file-write*)(allow file-read-metadata (literal "/private/tmp")(literal "${dirname(root)}")(literal "${root}"))
    (allow file-read* file-write* (subpath "${cwd}")(literal "/dev/null"))
    (deny process-fork)(deny mach-lookup (global-name "com.apple.securityd")(global-name "com.apple.securityd.xpc"))`;
}

export async function runShift(input: Shift, signal: AbortSignal): Promise<string> {
  signal.throwIfAborted();
  const shift = { ...input };
  const model = shift.subscription ? "gpt-6.2-sol" : "fixture";
  const provider = shift.subscription ?? shift.fixture;
  const root = realpathSync(shift.directory);
  const binary = realpathSync(shift.codex);
  // Only interpolate a private mkdtemp directory, never a repository path, in the sandbox profile.
  const location = shift.subscription ? /^\/private\/tmp\/[\w.-]+\/(preflight|run)$/ : /^\/private\/tmp\/[\w.-]+$/;
  if (process.platform !== "darwin" || !location.test(root) || (lstatSync(root).mode & 0o077))
    throw new Error("Expected a private macOS temporary directory");
  if (![1, 2].includes(shift.attempts) || ![shift.deadline, shift.requests, shift.tools].every(
    (n) => Number.isSafeInteger(n) && n > 0)) throw new Error("Invalid limits");
  let files: Files = Object.freeze({ ...shift.files });
  const editable = new Set(shift.editable);
  if (Object.values(files).some((v) => typeof v !== "string") || shift.editable.some((f) => !Object.hasOwn(files, f)))
    throw new Error("Invalid file scope");
  const active = join(root, "active");
  const snapshot = join(active, "files.json");
  const requested = join(root, "stop-requested");
  const directory = lstatSync(active);
  const mode = lstatSync(snapshot).mode;
  let bytes = JSON.stringify(files);
  let version = 0;
  let requests = 0;
  let calls = 0;
  let attempts = 0;
  let retried = false;
  let workerOpen = false;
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
        if (!dir.isDirectory() || dir.ino !== directory.ino || readdirSync(active).length !== 1 ||
            !file.isFile() || file.nlink !== 1 || file.mode !== mode || !readFileSync(snapshot).equals(Buffer.from(bytes)))
          hold("checkpoint changed");
      }
    } catch { hold("control failure"); }
    return !reason;
  }

  async function repository(name: unknown, args: unknown, lifetime: AbortSignal) {
    if (calls >= shift.tools) return hold("tool limit");
    calls++;
    if (!object(args)) return hold("invalid tool");
    if (name === "repo_test") return shift.check(files, lifetime);
    const { file, oldText, newText } = args;
    if (typeof file !== "string" || !Object.hasOwn(files, file)) return hold("outside scope");
    const content = files[file];
    if (name === "repo_read") return JSON.stringify({ content, version });
    if (name !== "repo_edit" || !editable.has(file)) return hold("outside scope");
    if (args.version !== version) return hold("stale edit");
    if (typeof oldText !== "string" || !oldText || typeof newText !== "string") return hold("invalid edit");
    const index = content.indexOf(oldText);
    if (index < 0 || index !== content.lastIndexOf(oldText)) return "No change. Read the file and match exactly once.";
    const next = Object.freeze({ ...files, [file]: content.replace(oldText, () => newText) });
    const serialized = JSON.stringify(next);
    const pending = join(root, "pending");
    writeFileSync(pending, serialized, { flag: "wx", mode, flush: true });
    if (!allowed()) return;
    renameSync(pending, snapshot);
    files = next;
    bytes = serialized;
    record("edit", { version: ++version, hash: hash() });
    return `Edited. Snapshot version ${version}.`;
  }

  async function attempt() {
    const key = randomUUID();
    const cwd = join(root, `worker-${attempts + 1}`);
    mkdirSync(cwd, { mode: 0o700 });
    const life = new AbortController();
    const lifetime = AbortSignal.any([life.signal, stop.signal]);
    const running = () => !lifetime.aborted && allowed();
    let thread: string | undefined;
    let turn: string | undefined;
    let completed = false;
    let lost = false;
    let answers = 0;
    let checking: Promise<void> | undefined;
    let serving: Promise<void> | undefined;

    // All retries pass this same admission point. App Server notifications omit some HTTP attempts.
    async function respond(req: IncomingMessage, res: ServerResponse) {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      const body: unknown = JSON.parse(Buffer.concat(chunks).toString());
      if (!turn || checking || !object(body) || body.model !== model || body.stream !== true)
        return hold("unexpected request");
      let offered = body.tools;
      if (shift.subscription) {
        // Sol advertises functions in a developer input, not the fixture's top-level tools.
        const groups = Array.isArray(body.input) ? body.input.filter((item: unknown) =>
          object(item) && item.type === "additional_tools") : [];
        const group = groups[0];
        if ("tools" in body || groups.length !== 1 || !object(group) || group.role !== "developer" ||
            !Array.isArray(group.tools) || group.tools.length !== 1 || !object(group.tools[0]) ||
            group.tools[0].type !== "namespace" || group.tools[0].name !== "functions" ||
            !object(body.reasoning) || body.reasoning.effort !== "medium" || body.store !== false ||
            body.parallel_tool_calls !== false || body.tool_choice !== "auto") return hold("unexpected request");
        offered = group.tools[0].tools;
      }
      if (!Array.isArray(offered) || offered.length !== tools.length ||
          !tools.every(t => offered.some((v: unknown) => object(v) && v.type === "function" && v.name === t.name)))
        return hold("unexpected request");
      while (running()) {
        if (requests >= shift.requests) return hold("request limit");
        record("request", { count: ++requests });
        const result = await provider(body, lifetime);
        if (!running()) return;
        if (typeof result === "string") {
          answers++;
          res.writeHead(200, { "Content-Type": "text/event-stream" });
          res.end(result);
          return;
        }
        const transportLoss = shift.subscription && result === 0;
        if (!transportLoss && ![429, 502, 503, 504].includes(result)) return hold("provider failure");
        if (retried || requests >= shift.requests) return hold("retry exhausted");
        retried = true;
        record("retry", transportLoss ? { transport: true } : { status: result });
        await pause(250, undefined, { signal: lifetime });
      }
    }

    function failure(error: unknown) {
      if (!(lifetime.aborted && error instanceof Error && error.name === "AbortError")) hold("control failure");
    }
    const server = createServer((req, res) => {
      if (req.headers.authorization !== `Bearer ${key}` || req.method !== "POST" || req.url !== "/v1/responses") {
        res.writeHead(403).end();
        return;
      }
      if (!running() || serving || completed) return hold("unexpected request");
      serving = respond(req, res).catch(failure).finally(() => { serving = undefined; });
    });
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      server.on("error", failure);
      const address = server.address();
      if (!address || typeof address === "string") throw new Error("Missing loopback address");
      const sandbox = configure(cwd, root, address.port, model);
      if (!allowed()) return false;
      const worker = spawn("/usr/bin/sandbox-exec", ["-p", sandbox, binary, "app-server", "--stdio"], {
        cwd, detached: true, stdio: ["pipe", "pipe", "ignore"],
        env: { HOME: cwd, TMPDIR: cwd, CODEX_HOME: cwd, PATH: "/usr/bin:/bin", FIXTURE_KEY: key },
      });
      attempts++;
      workerOpen = true;
      const closed = new Promise<void>((resolve) => worker.once("close", () => resolve()));
      const kill = () => worker.kill("SIGKILL");
      stop.signal.addEventListener("abort", kill, { once: true });
      worker.once("exit", () => life.abort());
      worker.on("error", failure);
      worker.stdin.on("error", failure);
      const send = (message: object) => worker.stdin.write(JSON.stringify(message) + "\n");
      let expected = 1;
      function receive(message: unknown) {
        if (!object(message)) return hold("invalid event");
        const { id, method, params, result } = message;
        if (method === "item/tool/call") {
          if (!object(params) || !turn || params.threadId !== thread || params.turnId !== turn ||
              checking || completed || !answers || id === undefined) return hold("unexpected tool");
          checking = repository(params.tool, params.arguments, lifetime).then((text) => {
            if (!running()) return;
            if (typeof text !== "string") return hold("invalid feedback");
            send({ id, result: { success: true, contentItems: [{ type: "inputText", text }] } });
          }).catch(failure).finally(() => { checking = undefined; });
        } else if (id !== undefined) {
          if (method !== undefined || id !== expected || !object(result)) return hold("unexpected RPC");
          expected++;
          if (id === 1) {
            if (typeof result.userAgent !== "string" || !result.userAgent.startsWith("next_shift/0.180.0 "))
              return hold("unsupported version");
            send({ method: "initialized" });
            send({ id: 2, method: "thread/start", params: {
              isolatedDynamicTools: true, dynamicTools: tools, ephemeral: true, environments: [],
              approvalPolicy: "never", sandbox: "read-only", allowProviderModelFallback: false,
              baseInstructions: "Use only the supplied tools. Read the current files before editing.",
              developerInstructions: "The host verifies your work. Finish with a short text summary.",
            } });
          } else if (id === 2) {
            if (result.isolatedDynamicTools !== true || result.approvalPolicy !== "never" ||
                result.model !== model || result.modelProvider !== "lab" || !object(result.sandbox) ||
                result.sandbox.type !== "readOnly" || !object(result.thread) || result.thread.ephemeral !== true ||
                typeof result.thread.id !== "string") return hold("unexpected configuration");
            thread = result.thread.id;
            const text = `${shift.prompt}\nFiles: ${JSON.stringify(Object.keys(files))}. Editable: ${JSON.stringify([...editable])}.` +
              (attempts > 1 ? "\nPrevious worker lost. Inspect saved progress before continuing." : "");
            send({ id: 3, method: "turn/start", params: { threadId: thread, input: [{ type: "text", text }] } });
          } else if (id === 3 && object(result.turn) && typeof result.turn.id === "string" && result.turn.status === "inProgress") {
            turn = result.turn.id;
          } else hold("unexpected turn");
        } else if (method === "turn/completed") {
          if (!object(params) || !turn || params.threadId !== thread || !object(params.turn) || params.turn.id !== turn ||
              completed || checking || !answers || params.turn.status !== "completed" || params.turn.error ||
              !Array.isArray(params.turn.items)) return hold("incomplete turn");
          const last: unknown = params.turn.items.at(-1);
          if (!object(last) || last.type !== "agentMessage" || typeof last.text !== "string" || !last.text.trim())
            return hold("missing answer");
          completed = true;
          worker.stdin.end();
        } else if (method === "thread/closed" && !completed) {
          if (!turn || !object(params) || params.threadId !== thread) return hold("unexpected session");
          lost = true;
          life.abort();
          kill();
        } else if (method === "error" || typeof method !== "string") hold("worker error");
      }
      createInterface({ input: worker.stdout }).on("error", failure).on("line", (line) => {
        try { if (running()) receive(JSON.parse(line)); }
        catch { hold("invalid event"); }
      });
      try {
        record("start", { pid: worker.pid, hash: hash() });
        send({ id: 1, method: "initialize", params: {
          clientInfo: { name: "next_shift", version: "1" }, capabilities: { experimentalApi: true },
        } });
      } catch { hold("control failure"); }
      await closed;
      stop.signal.removeEventListener("abort", kill);
      if (worker.pid) {
        try { process.kill(-worker.pid, 0); throw new Error("Worker group still running"); }
        catch (error) { if (!object(error) || error.code !== "ESRCH") throw error; }
      }
      workerOpen = false;
      record("close", { exit: worker.exitCode, signal: worker.signalCode, answers, completed });
      if (!allowed()) return false;
      if (completed && worker.exitCode === 0) return true;
      // A closed session or unexpected EOF is loss only during an unfinished, identified turn.
      const interrupted = lost || worker.signalCode === "SIGKILL" || worker.exitCode === 0;
      if (completed || !turn || !interrupted) hold("worker failed");
      return false;
    } finally {
      life.abort();
      const closing = new Promise<void>((resolve) => server.close(() => resolve()));
      server.closeAllConnections();
      await Promise.all([closing, checking, serving]);
      if (!workerOpen) rmSync(cwd, { recursive: true });
    }
  }

  mkdirSync(join(root, "claimed"));
  const cancel = () => hold("owner stop");
  signal.addEventListener("abort", cancel, { once: true });
  const monitor = setInterval(allowed, 25);
  try {
    while (allowed() && attempts < shift.attempts && requests < shift.requests) {
      const finished = await attempt();
      if (!allowed()) break;
      if (!finished) continue;
      for (const event of ["verify", "replay"]) {
        const passed = await shift.verify(files, stop.signal) === true;
        record(event, { passed, hash: hash() });
        if (!passed) hold("verification failed");
        if (!allowed()) break;
      }
      if (allowed()) {
        renameSync(active, join(root, "awaiting-review"));
        reason = "awaiting review";
      }
      break;
    }
    if (!reason) hold("loss limit");
  } catch (error) {
    hold("control failure");
    // Never claim closure or remove a workspace while process ownership is uncertain.
    if (workerOpen) throw error;
  } finally {
    clearInterval(monitor);
    signal.removeEventListener("abort", cancel);
  }
  writeFileSync(join(root, "closed.json"), JSON.stringify({ outcome: reason, attempts, requests, calls, retried }),
    { flag: "wx", flush: true });
  return reason ?? "hold";
}
