// Test-only fetch replacement in an OS sandbox that denies all network access.
import assert from "node:assert/strict";
import { appendFileSync, readFileSync } from "node:fs";
import { zstdDecompressSync } from "node:zlib";

const crash = process.env.SCENARIO === "sdk-recovery";
// The replacement continues after the first acknowledged edit.
let calls = crash && process.env.ATTEMPT === "2" ? 2 : 0;
globalThis.fetch = async (url, init) => {
  assert.equal(url, "https://chatgpt.com/backend-api/codex/responses");
  assert.equal(init?.redirect, "error");
  assert.equal(new Headers(init?.headers).get("chatgpt-account-id"), "synthetic-account");
  const denied = { code: "ERR_ACCESS_DENIED" };
  const path = process.env.SHIFT_AUTH;
  assert.ok(path);
  assert.throws(() => readFileSync(path), denied);
  assert.throws(() => readFileSync("../files.json"), denied);
  assert.throws(() => readFileSync("../../test/verify.mjs"), denied);
  assert.throws(() => appendFileSync("../../events", "unauthorized"), denied);
  assert.equal(process.permission.has("child"), false);

  // Pi sends either plain JSON or a zstd-compressed body.
  const body = init?.body;
  assert.ok(typeof body === "string" || body instanceof Uint8Array);
  const json = typeof body === "string" ? body : zstdDecompressSync(body).toString();
  const reminders = [...json.matchAll(/Turns left including this one: (\d+)/g)];
  assert.equal(reminders.length, 1);
  const remaining = reminders[0][1];
  const last = JSON.parse(json).input.at(-1);
  assert.equal(last.role, "developer");
  assert.match(last.content, /^Turns left including this one:/);
  if (remaining === "1") assert.match(last.content, /Reply now without tools/);
  appendFileSync("turns", remaining + ",");
  appendFileSync("dispatches", String(++calls));
  if (crash && process.env.ATTEMPT === "1" && calls === 3) process.kill(process.pid, "SIGKILL");
  if (calls === 1 || (calls === 4 && process.env.SCENARIO === "sdk-retry"))
    return new Response("503 Service Unavailable", { status: 503 });

  const java = process.env.SCENARIO === "sdk-java";
  if (java && calls === 4) assert.match(json, /Public tests passed/);
  const item = calls === 4 ? {
    type: "message", id: "msg_4", role: "assistant",
    content: [{ type: "output_text", text: process.env.SCENARIO === "sdk-empty" ? "" : "synthetic-answer" }],
  } : {
    type: "function_call", id: `fc_${calls}`, call_id: `call_${calls}`,
    name: java && calls === 3 ? "repo_test" : "repo_edit",
    arguments: JSON.stringify(java ? (calls === 3 ? {} : {
      file: "src/main/java/Cap.java", oldText: "return n;", newText: "return Math.max(0, n);",
    }) : {
      file: "cap.mjs", oldText: calls === 2 ? "=> n;" : "Math.max(0, n)",
      newText: calls === 2 ? "=> Math.max(0, n);" : "Math.min(4, Math.max(0, n))",
    }),
  };
  const events = [
    { type: "response.output_item.done", output_index: 0, item },
    { type: "response.completed", response: { id: `resp_${calls}`, status: "completed", output: [item] } },
  ];
  return new Response(events.map(event => `data: ${JSON.stringify(event)}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" },
  });
};
