// Dedicated Node child. Never load project code or execute candidate files here.
import {
  createAgentSession, DefaultResourceLoader, ModelRuntime, readStoredCredential,
  SessionManager, SettingsManager, VERSION, type AgentSessionEvent,
} from "@earendil-works/pi-coding-agent";
import { appendFileSync, existsSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";

const provider = "openai-codex";

function subscription(path: string, deadline: number) {
  const permissions = process.permission;
  if (!permissions || permissions.has("child") || permissions.has("fs.read") || permissions.has("fs.write") ||
      !("drop" in permissions) || typeof permissions.drop !== "function") process.exit(76);
  const stored = readStoredCredential(provider, path);
  permissions.drop("fs.read", path);
  // Pi refreshes tokens with less than five minutes left. No refresh or profile changes here.
  if (permissions.has("fs.read", path) || stored?.type !== "oauth" ||
      typeof stored.access !== "string" || !stored.access || !Number.isFinite(stored.expires) ||
      stored.expires <= deadline + 300_000) process.exit(76);
  const token = { type: stored.type, access: stored.access, expires: stored.expires, refresh: "" };
  return {
    async read(id: string) { return id === provider ? token : undefined; },
    async list() { return [{ providerId: provider, type: token.type }]; },
    async modify(): Promise<never> { throw new Error("Read-only credentials"); },
    async delete(): Promise<never> { throw new Error("Read-only credentials"); },
  };
}

function record(fields: Record<string, number>) {
  try { appendFileSync("metrics", JSON.stringify(fields) + "\n", { mode: 0o600 }); }
  catch { process.exit(76); }
}

// Pi 1.12.0 uses fetch for Codex SSE. One successful parent admission permits one POST.
function guard(token: string, agent: string, cutoff: number) {
  const send = globalThis.fetch;
  let admitted = 0;
  let sent = 0;
  function active() {
    if (!process.connected || !existsSync(agent) || Date.now() >= cutoff) process.exit(76);
  }
  globalThis.fetch = async (url, init) => {
    try {
      active();
      if (admitted !== sent + 1 || url !== "https://chatgpt.com/backend-api/codex/responses" ||
          init?.method !== "POST") process.exit(76);
      const headers = new Headers(init.headers);
      if (headers.get("authorization") !== `Bearer ${token}` || !headers.get("chatgpt-account-id")) process.exit(76);
      const body = init.body;
      if (typeof body !== "string" && !(body instanceof Uint8Array)) process.exit(76);
      const payload = JSON.parse(typeof body === "string" ? body : zstdDecompressSync(body).toString());
      if (payload.model !== "gpt-6.2-sol" || payload.reasoning?.effort !== "medium") process.exit(76);
      record({ dispatch: ++sent });
    } catch { process.exit(76); }
    active();
    const response = await send(url, { ...init, redirect: "error" });
    record({ status: response.status });
    return response;
  };
  return () => {
    active();
    if (admitted !== sent) process.exit(76);
    record({ admission: ++admitted });
  };
}

// Forward only the lifecycle fields used by the supervisor, never the transcript.
function report(event: AgentSessionEvent) {
  const { type } = event;
  if (type === "message_end" && event.message.role === "assistant") {
    const { role, stopReason, content, usage } = event.message;
    if (usage && [usage.input, usage.output, usage.cacheRead, usage.cost.total].every(Number.isFinite))
      record({ input: usage.input, output: usage.output, cacheRead: usage.cacheRead, estimate: usage.cost.total });
    const hasText = content.some((part) => part.type === "text" && part.text.trim().length > 0);
    console.log(JSON.stringify({ type, message: { role, stopReason, hasText } }));
  } else if (type === "agent_settled") console.log(JSON.stringify({ type, aborted: event.aborted }));
  else if (type === "auto_retry_start" || type === "auto_retry_end" || type === "turn_start")
    console.log(JSON.stringify({ type }));
}

async function main() {
  const { SHIFT_AUTH: path, SHIFT_MODE: mode, PI_CODING_AGENT_DIR: agentDir } = process.env;
  const deadline = Number(process.env.SHIFT_DEADLINE);
  const cutoff = Number(process.env.SHIFT_CUTOFF);
  const prompt = process.argv[2];
  if (!process.send || VERSION !== "1.12.0" || !path || !agentDir || !prompt ||
      (mode !== "preflight" && mode !== "live") || process.permission?.has("net") !== (mode === "live") ||
      !Number.isSafeInteger(deadline) || !Number.isSafeInteger(cutoff) || cutoff > deadline ||
      Date.now() >= cutoff) process.exit(76);
  const credentials = subscription(path, deadline);
  const selected = await credentials.read(provider);
  if (!selected || process.permission?.has("fs.read", "../files.json") || process.permission?.has("fs.write", "../files.json"))
    process.exit(76);
  const admit = guard(selected.access, agentDir, cutoff);
  const { default: worker, modelId, names } = await import("./worker.ts");
  const cwd = process.cwd();
  const settingsManager = SettingsManager.create(cwd, agentDir);
  if (settingsManager.getTransport() !== "sse" || settingsManager.getCompactionEnabled() ||
      settingsManager.getCacheWarmingMode() !== "off" || settingsManager.getRetrySettings().maxRetries !== 1 ||
      settingsManager.getProviderRetrySettings().maxRetries !== 0) process.exit(76);
  const resourceLoader = new DefaultResourceLoader({
    cwd, agentDir, settingsManager, noExtensions: true, noSkills: true, noThemes: true,
    noPromptTemplates: true, noContextFiles: true,
    extensionFactories: [worker, (pi) => {
      // Last hook, after the worker obtained admission. Renaming active invalidates agentDir.
      pi.on("before_provider_request", () => {
        admit();
        if (mode === "preflight") process.exit(72);
      });
    }],
  });
  await resourceLoader.reload();
  const modelRuntime = await ModelRuntime.create({ credentials, modelsPath: null, allowModelNetwork: false });
  try {
    const model = modelRuntime.getModel(provider, modelId);
    if (!model || !modelRuntime.isUsingSubscription(provider)) process.exit(76);
    const { session, modelFallbackMessage, extensionsResult } = await createAgentSession({
      cwd, agentDir, settingsManager, modelRuntime, model, resourceLoader, thinkingLevel: "medium",
      sessionManager: SessionManager.inMemory(cwd), noTools: "builtin", tools: names,
    });
    try {
      await session.bindExtensions({ onError: () => process.exit(76) });
      const { errors, extensions } = extensionsResult;
      const active = session.getActiveToolNames();
      if (modelFallbackMessage || errors.length || extensions.length !== 2 ||
          extensions.some((e) => e.handlers.get("before_provider_request")?.length !== 1) ||
          !session.extensionRunner.hasHandlers("before_provider_request") ||
          active.length !== names.length || !names.every((name) => active.includes(name) && extensions[0].tools.has(name)) ||
          session.model?.provider !== provider || session.model.id !== modelId || session.thinkingLevel !== "medium")
        process.exit(76);
      session.subscribe((event) => {
        // Disable future retries locally before Pi can reset its per-response counter.
        if (event.type === "auto_retry_start") session.setAutoRetryEnabled(false);
        report(event);
      });
      await session.prompt(prompt, { expandPromptTemplates: false });
    } finally {
      await session.extensionRunner.emit({ type: "session_shutdown", reason: "quit" });
      session.dispose();
    }
  } finally { modelRuntime.dispose(); }
}

// SDK errors can contain provider responses. Report failure without disclosing them.
if (import.meta.main) main().catch(() => process.exit(76));
