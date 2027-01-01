// Loaded only by the dedicated offline Pi CLI. The parent never sends expected output.
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { fauxAssistantMessage as message, fauxProvider, fauxToolCall } from "@earendil-works/pi-ai";
import { readFileSync } from "node:fs";
import { admitRequest, registerTools } from "./worker.ts";

export default function offline(pi: ExtensionAPI) {
  const permissions = process.permission;
  if (!permissions || permissions.has("net") || permissions.has("child") ||
      permissions.has("fs.read", "../files.json") || permissions.has("fs.write", "../files.json")) process.exit(76);
  registerTools(pi);
  const provider = fauxProvider({ provider: "offline", models: [{ id: "fixture" }] });
  pi.registerProvider(provider.provider);
  const edits: unknown = JSON.parse(readFileSync("edits.json", "utf8"));
  if (!Array.isArray(edits)) process.exit(76);
  const steps = edits.map(({ file, oldText, newText }) =>
    message(fauxToolCall("repo_edit", { file, oldText, newText }), { stopReason: "toolUse" }));
  steps.push(message(fauxToolCall("repo_test", {}), { stopReason: "toolUse" }), message("Done"));
  provider.setResponses(steps.map((step) => async () => {
    await admitRequest();
    return step;
  }));
}
