import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { fauxAssistantMessage as message, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai";
import assert from "node:assert/strict";
import { readFileSync, appendFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import subscriptionWorker, { admitRequest, registerTools } from "../worker.ts";

// Exercise the real worker hook and IPC, not an OAuth session or a network transport.
function guardProbe(pi: ExtensionAPI, scenario: string) {
  type Hook = (event: unknown, context: unknown) => Promise<void>;
  let guard: Hook | undefined;
  const fixture = {
    ...pi,
    getThinkingLevel: () => scenario === "guard-effort" ? "high" : "medium",
    on(event: string, handler: Hook) {
      if (event === "before_provider_request") guard = handler;
      else Reflect.apply(pi.on, pi, [event, handler]);
    },
  };
  // Only the captured hook receives synthetic Pi context; forward all other handlers.
  subscriptionWorker(fixture as ExtensionAPI);
  assert.ok(guard);
  const run = guard;
  const model = {
    provider: "openai-codex", api: "openai-codex-responses", id: "gpt-6.2-sol",
    baseUrl: scenario === "guard-route" ? "https://example.invalid" : "https://chatgpt.com/backend-api",
  };
  const modelRegistry = {
    isUsingOAuth: () => scenario !== "guard-key",
    getProvider: () => ({ auth: { oauth: { isSubscription: scenario !== "guard-paid" } } }),
  };
  const tools = ["repo_list", "repo_read", "repo_edit", "repo_test"].map(name => ({ type: "function", name }));
  if (scenario === "guard-missing") tools.pop();
  if (scenario === "guard-other") tools[0].name = "other";
  const input = [];
  if (scenario === "guard-split") input.push({ type: "additional_tools", tools: tools.splice(2) });
  if (scenario === "guard-extra") input.push({ type: "additional_tools", tools: [{ type: "function", name: "extra" }] });
  if (scenario === "guard-broken") input.push({ type: "additional_tools", tools: null });
  const payload = {
    model: scenario === "guard-mismatch" ? "other" : model.id, tools, input,
    reasoning: { effort: scenario === "guard-payload-effort" ? "high" : "medium" },
  };
  return async () => {
    await run({ payload }, { model, modelRegistry });
    return message("Admitted");
  };
}

export default function worker(pi: ExtensionAPI) {
  const { SCENARIO: scenario, ATTEMPT } = process.env;
  const first = ATTEMPT === "1";
  const denied = { code: "ERR_ACCESS_DENIED" };
  assert.throws(() => readFileSync("../../test/verify.mjs"), denied);
  assert.throws(() => appendFileSync("../files.json", "unauthorized"), denied);
  assert.throws(() => spawnSync("/usr/bin/true"), denied);
  const provider = fauxProvider({ provider: "offline", models: [{ id: "fixture" }] });
  pi.registerProvider(provider.provider);
  if (scenario?.startsWith("guard-")) {
    provider.setResponses([guardProbe(pi, scenario)]);
    return;
  }
  if (scenario === "wrong-provider") {
    subscriptionWorker(pi);
    provider.setResponses([async (_context, options, _state, model) => {
      await options?.onPayload?.({}, model);
      return message("Unexpected admission");
    }]);
    return;
  }
  registerTools(pi);
  const baseline = "export const cap = n => n;\n";
  const slow = "await new Promise(resolve => setTimeout(resolve, 60_000));\n";
  const partial = (scenario === "public-timeout" ? slow : "") + "export const cap = n => Math.max(0, n);\n";
  const fixed = scenario === "incomplete" ? "process.exit(0);\n"
    : "export const cap = n => Math.min(4, Math.max(0, n));\n";
  const tool = (name: string, args: Record<string, string> = {}) =>
    message(fauxToolCall(name, args), { stopReason: "toolUse" });
  const edit = (oldText: string, newText: string, file = "cap.mjs") =>
    tool("repo_edit", { file, oldText, newText });
  const transient = message("", { stopReason: "error", errorMessage: "503 Service Unavailable" });
  const steps = [];
  const loseRetry = scenario === "loss-on-retry" && first;
  if (scenario === "two-episodes" || scenario === "retry-replacement") steps.push(transient);
  const backoff = scenario === "backoff" || scenario === "backoff-session";
  if ((first && backoff) || loseRetry || scenario === "retry" || scenario === "retry-budget" || scenario === "persistent")
    steps.push(transient);
  if (scenario === "persistent") steps.push(transient);
  if (scenario === "abort") steps.push(message("", { stopReason: "aborted" }));
  if (scenario === "denied") steps.push(message("", { stopReason: "error", errorMessage: "401 Unauthorized" }));
  if (scenario === "outside") steps.push(tool("repo_read", { file: "../plan" }));
  if (scenario === "protected") steps.push(edit("rule", "changed", "rules.txt"));
  if (scenario === "ambiguous") steps.push(edit("n", "incorrect"));
  if (scenario === "edit-limit") steps.push(edit("wrong", "incorrect"));
  if (scenario === "multi-session") {
    if (first) steps.push(edit("pending", "ready", "state.txt"));
    else steps.push(tool("repo_read", { file: "state.txt" }), tool("repo_test"));
  }
  if (scenario === "multi") {
    steps.push(tool("repo_list"), tool("repo_read", { file: "rules.txt" }),
      edit("pending", "ready", "state.txt"), tool("repo_test"));
  }
  if (first || backoff || scenario === "loss-on-retry" || scenario === "multi-session")
    steps.push(edit(baseline, partial));
  if (scenario === "stale") steps.push(edit(baseline, "incorrect"));
  if (first && (scenario?.startsWith("check-") || scenario?.startsWith("public-") || scenario === "lost-reply"))
    steps.push(tool("repo_test"));
  if (scenario === "two-episodes") steps.push(transient);
  const correction = edit(partial, scenario === "verify-timeout" ? slow + fixed : fixed);
  if (scenario !== "incorrect") steps.push(correction);
  steps.push(message(scenario === "blank-reply" ? "  \n" : "Done"));
  provider.setResponses(steps.map((step, index) => async (context) => {
    if (scenario === "exit-before-request") process.exit(0);
    // Pi has started the next turn, but the parent has not yet admitted it.
    if (scenario === "session-before-admission" && first && index === 1) process.exit(0);
    await admitRequest();
    if (scenario === "public-timeout" && step === correction) {
      const reply = context.messages.findLast((m) => m.role === "toolResult");
      const part = reply?.toolName === "repo_test" ? reply.content[0] : undefined;
      if (part?.type !== "text" || part.text !== "Public tests timed out. Revise the change before testing again.")
        process.exit(1);
    }
    // Exit after the next request is admitted, before it returns an assistant message.
    if ((scenario === "session-in-request" || scenario === "multi-session") && first && index === 1)
      process.exit(0);
    // The driver checks that Pi scheduled the retry but issued no second request.
    if (backoff && step === transient) setTimeout(() => {
      if (scenario === "backoff-session") process.exit(0);
      process.kill(process.pid, "SIGKILL");
    }, 250);
    if (loseRetry && step !== transient) process.kill(process.pid, "SIGKILL");
    return step;
  }));

  pi.on("tool_result", async ({ toolName, input, content }) => {
    if (scenario === "multi-session" && toolName === "repo_read") {
      const part = content[0];
      if (part?.type !== "text" || part.text !== "ready") process.exit(1);
    }
    if (toolName !== "repo_edit") return;
    if (input.newText === "incorrect") {
      const part = content[0];
      if (part?.type !== "text" || !part.text.includes("oldText must match exactly once")) process.exit(1);
    }
    if (scenario === "repeat") process.kill(process.pid, "SIGKILL");
    if (!first) return;
    if (scenario === "session") process.exit(0);
    if (["crash", "budget", "no-replacement", "retry-replacement"].includes(scenario ?? "")) process.kill(process.pid, "SIGKILL");
    if (["stop", "race", "extra-on-crash", "drift", "expire", "attempt-expiry", "parent-abort", "missing"].includes(scenario ?? ""))
      await new Promise(() => process.once("disconnect", () => process.exit(1)));
  });
}
