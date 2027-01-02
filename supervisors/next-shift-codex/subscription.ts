// One isolated admission. Only this process reads the approved Codex ChatGPT credential.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFileSync, lstatSync, readFileSync } from "node:fs";

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function credential(path: string, deadline: number) {
  const stat = lstatSync(path);
  assert(stat.isFile() && stat.uid === process.getuid?.() && stat.nlink === 1 && !(stat.mode & 0o077));
  const auth: unknown = JSON.parse(readFileSync(path, "utf8"));
  process.permission.drop("fs.read", path);
  assert(object(auth) && auth.auth_mode === "chatgpt" && object(auth.tokens));
  const { access_token: token, account_id: account } = auth.tokens;
  assert(typeof token === "string" && typeof account === "string" && account.trim());
  const claims: unknown = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
  assert(object(claims) && typeof claims.exp === "number" && Number.isSafeInteger(claims.exp) &&
    claims.exp * 1000 > deadline + 300_000);
  const identity = claims["https://api.openai.com/auth"];
  assert(object(identity) && identity.chatgpt_account_id === account);
  return { account, token };
}

// Only local categories cross the diagnostic boundary, never event fields or exception text.
function record(data: object) {
  appendFileSync("metrics", JSON.stringify(data) + "\n");
}

function usage(stream: string, untyped: boolean) {
  let result;
  let created: string | undefined;
  for (const line of stream.split(/\r?\n/)) {
    if (untyped && line && !/^(?:data:|event:|:)/.test(line)) return "invalid stream framing";
    if (!line.startsWith("data:") || line.slice(5).trim() === "[DONE]") continue;
    if (result) return "trailing event";
    let event: unknown;
    try { event = JSON.parse(line.slice(5)); }
    catch { return "invalid event JSON"; }
    if (!object(event) || typeof event.type !== "string") return "invalid event";
    if (["error", "response.failed", "response.incomplete"].includes(event.type)) return "provider stream failure";
    const r = event.response;
    // The subscription endpoint can omit Content-Type. Require a correlated lifecycle in that case.
    if (untyped && event.type === "response.created") {
      if (created || !object(r) || typeof r.id !== "string" || !r.id.trim()) return "invalid creation";
      created = r.id;
    }
    if (event.type !== "response.completed") continue;
    if (!object(r) || r.status !== "completed" || r.error) return "invalid completion";
    if (untyped && !created) return "missing creation";
    if (untyped && r.id !== created) return "response ID mismatch";
    if ((untyped || r.model !== undefined) && r.model !== "gpt-6.2-sol") return "model mismatch";
    if (!object(r.usage)) return "missing usage";
    const { input_tokens: input, output_tokens: output, input_tokens_details: details } = r.usage;
    const cached = object(details) ? details.cached_tokens : undefined;
    if (typeof input !== "number" || typeof output !== "number" || !Number.isSafeInteger(input) ||
        !Number.isSafeInteger(output) || input < 0 || output < 0) return "invalid usage";
    if (r.usage.total_tokens !== input + output) return "inconsistent total";
    if (typeof cached !== "number" || !Number.isSafeInteger(cached) || cached < 0 || cached > input)
      return "invalid cache count";
    result = { input, output, cached };
  }
  return result ?? "missing completion";
}

async function main() {
  const [, , mode, auth] = process.argv;
  const task: unknown = JSON.parse(readFileSync(0, "utf8"));
  assert(object(task) && typeof task.deadline === "number" && typeof task.until === "number" &&
    object(task.body) && task.body.model === "gpt-6.2-sol" && object(task.body.reasoning) &&
    task.body.reasoning.effort === "medium" && task.body.stream === true && task.body.store === false);
  const stat = lstatSync(auth);
  assert(stat.ino === task.ino && stat.mtimeMs === task.mtimeMs && process.permission.has("net") === (mode === "run"));
  const { account, token } = credential(auth, task.deadline);
  // Do not relay arbitrary headers, service tiers, client metadata or provider options.
  const { input, model, reasoning, store, stream: streaming, tool_choice, parallel_tool_calls } = task.body;
  const body = JSON.stringify({ model, input, store, stream: streaming, tool_choice, parallel_tool_calls,
    reasoning: { effort: reasoning.effort }, include: ["reasoning.encrypted_content"] });
  assert(lstatSync("active").ino === task.inode &&
    createHash("sha256").update(readFileSync("active/files.json")).digest("hex") === task.snapshot &&
    Date.now() < Math.min(task.deadline, task.until));
  if (mode === "preflight") {
    record({ preflight: true });
    return;
  }
  assert(mode === "run");
  record({ dispatch: Date.now() });
  const response = await fetch("https://chatgpt.com/backend-api/codex/responses", {
    method: "POST", redirect: "error", body,
    headers: { authorization: `Bearer ${token}`, "chatgpt-account-id": account, originator: "next_shift",
      "openai-beta": "responses=experimental", accept: "text/event-stream", "content-type": "application/json" },
  }).catch((error: unknown) => {
    // No response or tool output was delivered. The parent charges the shared retry.
    const code = error instanceof TypeError && object(error.cause) ? error.cause.code : undefined;
    if (typeof code !== "string" || !["ECONNRESET", "EAI_AGAIN", "ETIMEDOUT", "UND_ERR_SOCKET"].includes(code))
      throw error;
    record({ transient: code });
    return undefined;
  });
  if (!response) {
    process.stdout.write("0"); // No HTTP status.
    return;
  }
  record({ status: response.status });
  if (response.status !== 200) {
    await response.body?.cancel();
    process.stdout.write(JSON.stringify(response.status));
    return;
  }
  const type = response.headers.get("content-type");
  if (type !== null && type.split(";")[0] !== "text/event-stream") {
    record({ failure: "unexpected content type" });
    await response.body?.cancel();
    throw new Error();
  }
  const stream = await response.text().catch(() => {
    record({ failure: "body read" });
    throw new Error();
  });
  const counts = usage(stream, type === null);
  if (typeof counts === "string") {
    record({ failure: counts });
    throw new Error();
  }
  record(counts);
  process.stdout.write(JSON.stringify(stream));
}

main().catch(() => { process.exitCode = 1; });
