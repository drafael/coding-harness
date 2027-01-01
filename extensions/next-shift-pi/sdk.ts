// Dedicated Node child. Never load project code or execute candidate files here.
import {
  createAgentSession, DefaultResourceLoader, ModelRuntime, readStoredCredential,
  SessionManager, SettingsManager, VERSION, type AgentSessionEvent,
} from "@earendil-works/pi-coding-agent";
import { existsSync } from "node:fs";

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

// Forward only the lifecycle fields used by the supervisor, never the transcript.
function report(event: AgentSessionEvent) {
  const { type } = event;
  if (type === "message_end" && event.message.role === "assistant") {
    const { role, stopReason, content } = event.message;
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
        if (Date.now() >= cutoff || !existsSync(agentDir)) process.exit(76);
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
