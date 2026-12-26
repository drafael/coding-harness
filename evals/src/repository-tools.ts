import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { asset } from "./assets.js";
import type { upstream } from "./upstream.js";
import { type historical, referencePatch } from "./historical.js";
import type { Task } from "./cases.js";
import { workspace, type Workspace } from "./workspace.js";
import { CandidateError, compile, execute } from "./sandbox.js";

type HistoryTask = (typeof historical)[number] | (typeof upstream)[number];

function applyReference(cwd: string, task: HistoryTask) {
  if (!("reference" in task)) {
    const { file, text } = referencePatch(task);
    writeFileSync(join(cwd, file), text);
    return;
  }
  for (const [file, text] of Object.entries(task.reference())) {
    if (!task.allowed.includes(file)) throw Error("Out-of-scope reference patch: " + file);
    writeFileSync(join(cwd, file), text);
  }
}

function verifyRevision(work: Workspace, task: HistoryTask, revision: "baseline" | "reference") {
  const { errors, cwd } = compile(work, task);
  if (errors) throw Error(task.id + " compiler preflight: " + errors);
  for (const check of task.checks) {
    const value = execute(cwd, check.driver, { nodeTest: true });
    const shouldPass = revision === "reference" || check.role === "compatibility";
    if (isDeepStrictEqual(value, check.expected) !== shouldPass)
      throw Error(`${task.id} unexpected ${revision} result: ${check.name}`);
  }
}

export function verifyHistory(tasks: typeof historical | typeof upstream) {
  for (const task of tasks) {
    const work = workspace(task);
    try {
      verifyRevision(work, task, "baseline");
      applyReference(work.cwd, task);
      verifyRevision(work, task, "reference");
    } finally {
      work.cleanup();
    }
  }
}

const request = z.discriminatedUnion("name", [
  z.strictObject({ name: z.literal("repo_list"), args: z.strictObject({}) }),
  z.strictObject({
    name: z.literal("repo_read"),
    args: z.strictObject({ file: z.string() }),
  }),
  z.strictObject({
    name: z.literal("repo_edit"),
    args: z.strictObject({
      file: z.string(),
      oldText: z.string().min(1),
      newText: z.string(),
    }),
  }),
  z.strictObject({ name: z.literal("repo_test"), args: z.strictObject({}) }),
]);

type RepositoryTask = Task & { checks: NonNullable<Task["checks"]> };
function isRepository(task: Task): task is RepositoryTask {
  return !!task.autonomous && !!task.checks;
}

function publicHistoryFailures(cwd: string, task: RepositoryTask) {
  const failures: string[] = [];
  for (const check of task.checks) {
    if (check.role !== "reproduction" && check.role !== "compatibility") continue;
    try {
      const actual = execute(cwd, check.driver, { nodeTest: true });
      if (!isDeepStrictEqual(actual, check.expected))
        failures.push(
          JSON.stringify({
            name: check.name,
            expected: check.expected,
            actual,
          }),
        );
    } catch (error) {
      if (!(error instanceof CandidateError)) throw error;
      failures.push(check.name + ": execution failed");
    }
  }
  return failures;
}

function runPublicChecks(w: Workspace, task: RepositoryTask) {
  const { errors, cwd } = compile(w, task);
  if (errors) return { action: "test: type error", text: errors };
  if (task.history) {
    const failures = publicHistoryFailures(cwd, task);
    return failures.length
      ? { action: "test: failed", text: failures.join("\n") }
      : {
          action: "test: passed",
          text: task.history.repository
            ? "Strict compilation, public reproduction and compatibility check passed."
            : "Strict compilation, existing provider tests and issue reproduction passed.",
        };
  }
  const reproduction = task.checks.find((check) => check.role === "reproduction");
  if (!reproduction) throw Error("Missing public reproduction: " + task.id);
  const { expected } = reproduction;
  let actual: unknown;
  try {
    actual = execute(w.cwd, asset("executors/public.mjs"));
  } catch (error) {
    if (!(error instanceof CandidateError)) throw error;
    return {
      action: "test: error",
      text: "Public reproduction threw or produced invalid output.",
    };
  }
  const ok = isDeepStrictEqual(actual, expected);
  return {
    action: ok ? "test: passed" : "test: failed",
    text: ok
      ? "Strict TypeScript and public reproduction passed."
      : JSON.stringify({ expected, actual }),
  };
}

// The client never resolves model-provided paths or executes candidate code.
// Only the parent writes files; tests run under the same restrictions as grading.
export function repositoryTool(w: Workspace, taskId: string, raw: unknown) {
  const { task } = w;
  const call = request.safeParse(raw).data;
  if (task.id !== taskId || !isRepository(task) || !call)
    return { action: "denied", text: "Invalid repository request." };
  const names = Object.keys(task.files);
  if (call.name === "repo_list") return { action: "list", text: names.join("\n") };
  if (call.name === "repo_test") return runPublicChecks(w, task);
  const { file } = call.args;
  if (!names.includes(file) || (call.name === "repo_edit" && !task.allowed.includes(file)))
    return {
      action: "denied",
      text: "File is not in scope for this operation.",
    };
  const path = join(w.cwd, file);
  if (!lstatSync(path).isFile()) throw Error("Unexpected repository entry");
  const body = readFileSync(path, "utf8");
  if (call.name === "repo_read") return { action: "read " + file, text: body };
  const { oldText, newText } = call.args;
  const index = body.indexOf(oldText);
  if (index < 0 || index !== body.lastIndexOf(oldText))
    return {
      action: "edit failed " + file,
      text: "oldText must match exactly once.",
    };
  writeFileSync(path, body.slice(0, index) + newText + body.slice(index + oldText.length));
  return { action: "edit " + file, text: "Edited " + file };
}
