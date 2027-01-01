import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const file = Type.String();
const exact = { additionalProperties: false };
const tools = {
  repo_list: ["List the supplied files.", Type.Object({}, exact)],
  repo_read: ["Read one supplied file.", Type.Object({ file }, exact)],
  repo_edit: ["Replace one unique exact match in an editable file.",
    Type.Object({ file, oldText: Type.String({ minLength: 1 }), newText: Type.String() }, exact)],
  repo_test: ["Run the public check on the current files.", Type.Object({}, exact)],
} as const;
export const names = Object.keys(tools);
export const modelId = "gpt-6.2-sol";

// Tool execution is sequential; a request admission or one tool owns the reply.
function ask(message: unknown): Promise<string> {
  return new Promise((resolve) => {
    if (!process.send) process.exit(79);
    process.once("message", (reply) => {
      if (typeof reply !== "string") process.exit(79);
      resolve(reply);
    });
    process.send(message, (error) => { if (error) process.exit(79); });
  });
}

export async function admitRequest(): Promise<void> {
  if (await ask("request") !== "ok") process.exit(79);
}

export function registerTools(pi: ExtensionAPI): void {
  if (!process.send) throw new Error("Requires a dedicated supervised worker");
  const turns = Number(process.env.SHIFT_TURNS);
  const calls = Number(process.env.SHIFT_TOOLS);
  const requests = Number(process.env.SHIFT_REQUESTS);
  if (![turns, calls, requests].every((n) => Number.isSafeInteger(n) && n > 0)) process.exit(76);
  let started = 0;
  let used = 0;
  const lost = () => process.exit(79);
  process.on("disconnect", lost);
  // A disconnect listener keeps the IPC channel referenced after Pi settles.
  pi.on("session_shutdown", () => { process.off("disconnect", lost); });
  pi.on("context_with_system", ({ messages }) => {
    const active = pi.getActiveTools();
    if (active.length !== names.length || !names.every((name) => active.includes(name))) process.exit(76);
    if (++started > turns) process.exit(75);
    // Only this request sees the reminder. The parent still enforces admission.
    const remaining = Math.min(turns, requests) - started + 1;
    if (remaining < 1) return;
    const advice = remaining === 1
      ? "Reply now without tools. Report any unfinished or unverified work."
      : "Reserve one turn for the final reply.";
    const content = `Turns left including this one: ${remaining}. ${advice}`;
    messages.push({ role: "system", content, timestamp: Date.now() });
  });
  pi.on("tool_execution_start", () => { if (++used > calls) process.exit(74); });

  for (const [name, [description, parameters]] of Object.entries(tools)) {
    pi.registerTool({
      name, label: name, description, parameters, executionMode: "sequential",
      async execute(_id, args) {
        const text = await ask({ name, args });
        return { content: [{ type: "text", text }], details: {} };
      },
    });
  }
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// Codex can carry tool declarations in the transcript as well as at top level.
function approvedPayload(payload: unknown, model: string): boolean {
  if (!object(payload) || payload.model !== model || !object(payload.reasoning) ||
      payload.reasoning.effort !== "medium" || !Array.isArray(payload.input)) return false;
  const declarations = payload.tools ?? [];
  if (!Array.isArray(declarations)) return false;
  const all: unknown[] = [...declarations];
  for (const item of payload.input) {
    if (!object(item) || item.type !== "additional_tools") continue;
    if (!Array.isArray(item.tools)) return false;
    all.push(...item.tools);
  }
  const seen = new Set<string>();
  for (const tool of all) {
    if (!object(tool) || tool.type !== "function" || typeof tool.name !== "string" ||
        !names.includes(tool.name)) return false;
    seen.add(tool.name);
  }
  return seen.size === names.length;
}

// Only the subscription route used in qualification. No model or credential fallback.
export default function worker(pi: ExtensionAPI): void {
  registerTools(pi);
  pi.on("before_provider_request", async ({ payload }, ctx) => {
    // Pi reports handler exceptions and continues. A failed guard must terminate instead.
    try {
      const model = ctx.model;
      if (model?.provider !== "openai-codex" || model.id !== modelId ||
          model.api !== "openai-codex-responses" || model.baseUrl !== "https://chatgpt.com/backend-api" ||
          !ctx.modelRegistry.isUsingOAuth(model) ||
          ctx.modelRegistry.getProvider(model.provider)?.auth?.oauth?.isSubscription !== true ||
          pi.getThinkingLevel() !== "medium" || !approvedPayload(payload, model.id)) process.exit(76);
      await admitRequest();
    } catch {
      process.exit(76);
    }
  });
}
