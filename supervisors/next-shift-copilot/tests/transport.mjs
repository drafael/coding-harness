// Prepended only to the disposable subscription reader. The OS also denies network access.
import strict from "node:assert/strict";
import { readFileSync as load } from "node:fs";

globalThis.fetch = async (url, init) => {
  strict.equal(url, "https://chatgpt.com/backend-api/codex/responses");
  strict(init && typeof init.body === "string");
  strict.equal(init.method, "POST");
  strict.equal(init.redirect, "error");
  const headers = new Headers(init.headers);
  strict.match(headers.get("authorization") ?? "", /^Bearer synthetic\..+\.unsigned$/);
  strict.equal(headers.get("chatgpt-account-id"), "example");
  strict.throws(() => load(process.argv[3]));
  const body = JSON.parse(init.body);
  strict.equal(body.model, "gpt-6.2-sol");
  strict.equal(body.reasoning.effort, "medium");
  strict.equal(body.store, false);
  strict.doesNotMatch(init.body, /private-case|known-good|synthetic\.|CODEX_AUTH/);
  strict.equal(body.stream, true);
  strict.equal(body.tools, undefined);
  strict.equal(body.input.length, 1);
  const prompt = body.input[0].content[0].text;
  strict.match(prompt, /^Clamp the argument/);
  const state = JSON.parse(prompt.split("\n").at(-1));
  const step = state.version;
  strict.deepEqual(state.editable, ["cap.mjs"]);
  if (step) strict.equal(state.feedback, "Failed public checks: public");
  const scenario = process.env.SCENARIO;
  if (scenario === "denied") return new Response(null, { status: 401 });
  if (scenario === "busy") return new Response(null, { status: 503 });
  if (scenario === "retry" && !step && !process.argv.includes("retried")) return new Response(null, { status: 429 });
  if (scenario === "reset" && !process.argv.includes("retried")) {
    throw new TypeError("network failure", { cause: { code: "ECONNRESET" } });
  }
  if (scenario === "body" && !process.argv.includes("retried")) {
    return new Response(new ReadableStream({
      start(controller) { setTimeout(() => controller.close(), 30_000); },
    }), { headers: { "content-type": "text/event-stream" } });
  }
  if (scenario === "hang" || (scenario === "loss" && !process.argv.includes("retried"))) {
    await new Promise(resolve => setTimeout(resolve, 30_000));
  }
  const source = scenario === "wrong" ? "export default n => Math.max(n, 0);" :
    scenario === "correct" && !step ? state.files["cap.mjs"] : "export default n => Math.min(4, Math.max(n, 0));";
  const text = scenario === "blank" ? " " : JSON.stringify({ version: step, changes: { "cap.mjs": source } });
  const id = `resp_${step}`;
  const item = scenario === "tool" ? { type: "function_call" } : {
    type: "message", role: "assistant", id: "msg_final", status: "completed",
    content: [{ type: "output_text", text, annotations: [] }],
  };
  const model = scenario === "untyped-no-model" ? undefined : scenario === "mismatch" ? "other" : body.model;
  const events = [
    { type: "response.created", response: { id: scenario === "untyped-crossed" ? "other" : id, output: [], status: "in_progress" } },
    { type: "response.output_item.done", item, output_index: 0 },
    { type: "response.completed", response: { id, output: [item], status: "completed", model,
      usage: { input_tokens: 20, input_tokens_details: { cached_tokens: 3 }, output_tokens: 2, total_tokens: scenario === "usage" ? 21 : 22 } } },
  ];
  if (scenario === "truncated") events.pop();
  if (scenario === "invalid") return new Response("data: private-case\n\n", {
    headers: { "content-type": "text/event-stream" },
  });
  if (scenario === "untyped-orphan") events.shift();
  const stream = events.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
  // Response(string) would automatically supply text/plain.
  if (scenario === "untyped-prefix") return new Response(Buffer.from("private-case\n" + stream));
  if (scenario?.startsWith("untyped")) return new Response(Buffer.from(stream));
  return new Response(stream, { headers: { "content-type": scenario === "plain" ? "text/plain" : "text/event-stream" } });
};
