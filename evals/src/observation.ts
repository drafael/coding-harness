import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { asset, script } from "./assets.js";
import type { Task } from "./cases.js";
import { problems } from "./problems.js";
import { CandidateError, compile, execute } from "./sandbox.js";
import type { Evidence } from "./model.js";
import type { Workspace } from "./workspace.js";

// Some pinned sources already contain @ts-ignore. Only grandfather the
// original directive with its exact following line, once per occurrence.
function addedSuppression(original: string, edited: string) {
  const directive = /@ts-(?:nocheck|ignore|expect-error)\b/;
  if (!directive.test(edited)) return false;
  const remaining = original.split("\n");
  const lines = edited.split("\n");
  for (const [index, line] of lines.entries()) {
    if (!directive.test(line)) continue;
    if (!line.trim().startsWith("// @ts-ignore") || !lines[index + 1]?.trim()) return true;
    const match = remaining.findIndex(
      (s, i) => s === line && remaining[i + 1] === lines[index + 1],
    );
    if (match < 0) return true;
    remaining[match] = "";
  }
  return false;
}

const files = z.record(z.string(), z.string());
const answer = z.object({ answer: z.string().trim().min(1), files });
type Snapshot = ReturnType<Workspace["capture"]>;

function submissionFiles(task: Task, reply: string, before: Snapshot, current: Snapshot) {
  if (!task.autonomous && JSON.stringify(before) !== JSON.stringify(current))
    throw new CandidateError("CLI changed the repository");
  if (!task.allowed.length) return;

  // Autonomous edits are already on disk. Closed-book clients submit replacements.
  const submitted = task.autonomous
    ? Object.fromEntries(task.allowed.map((file) => [file, current.files[file]!]))
    : answer.parse(
        JSON.parse(reply.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi, "")),
      ).files;
  if (!Object.entries(submitted).some(([file, text]) => text !== before.files[file]))
    throw new CandidateError("No edits");
  if (Object.keys(submitted).some((file) => !task.allowed.includes(file)))
    throw new CandidateError("Out-of-scope file");
  return submitted;
}

function observeScenarios(
  w: Workspace,
  checks: NonNullable<Task["checks"]>,
  build: ReturnType<typeof compile> | undefined,
) {
  const { task } = w;
  if (task.kind === "trace") {
    const logs = z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(readFileSync(join(w.cwd, "output.json"), "utf8")));
    if (Object.keys(logs).some((k) => !checks.some((check) => check.name === k)))
      throw new CandidateError("Unknown trace mode");
    return checks.map((check) => ({ value: logs[check.name] }));
  }
  return checks.map((check) => {
    if (build?.errors) return null;
    try {
      return {
        value: task.history
          ? execute(build?.cwd ?? w.cwd, check.driver, { nodeTest: true })
          : execute(w.cwd, script("executors/scenario.mjs", { BODY: check.driver })),
      };
    } catch (error) {
      if (!(error instanceof CandidateError)) throw error;
      // A thrown error in one scenario must not erase the other observations.
      return null;
    }
  });
}

function observeSolution(w: Workspace, problem: (typeof problems)[number]) {
  // Parse rather than embed object literals: JSON can contain a literal __proto__ key.
  const inputs = JSON.stringify(problem.examples.map(([input]) => input));
  return execute(w.cwd, script("executors/solution.mjs", { INPUTS: JSON.stringify(inputs) }));
}

function applyAndObserve(
  w: Workspace,
  submitted: Record<string, string>,
  build: ReturnType<typeof compile> | undefined,
): unknown {
  const { task } = w;
  const read = (name: string) => readFileSync(join(w.cwd, name), "utf8");
  const run = (source: string) => execute(w.cwd, source);
  const testPrice = (cents: number, qty: number) =>
    run(script("scenarios/smoke/price.mjs", { CENTS: String(cents), QUANTITY: String(qty) }));

  // Capture the failing case on the untouched fixture before applying the repair.
  let red: unknown = null;
  if (task.id === "red-green") {
    const [example] = z
      .tuple([
        z.object({
          cents: z.number().positive().int(),
          qty: z.literal(0),
          expected: z.literal(0),
        }),
      ])
      .parse(JSON.parse(submitted["test.json"] ?? "null"));
    red = testPrice(example.cents, example.qty);
  }

  if (!task.autonomous) {
    for (const [file, text] of Object.entries(submitted)) writeFileSync(join(w.cwd, file), text);
  }
  if (task.checks) return observeScenarios(w, task.checks, build);
  if (task.kind === "implementation") {
    const solution = problems.find((p) => p.id === task.id);
    if (!solution) throw Error("Missing test vectors: " + task.id);
    return observeSolution(w, solution);
  }
  if (task.kind === "trace") return JSON.parse(read("output.json"));

  switch (task.id) {
    case "red-green": {
      const [{ cents, qty }] = JSON.parse(read("test.json"));
      return {
        red,
        green: testPrice(cents, qty),
        other: testPrice(98, 0),
      };
    }
    case "page":
      return run(asset("scenarios/smoke/page.mjs"));
    case "validate":
      return run(asset("scenarios/smoke/validate.mjs"));
    case "config":
      return {
        active: execute(w.cwd, asset("scenarios/smoke/config.mjs"), {
          settings: "active.json",
        }),
        fallback: run(asset("scenarios/smoke/config.mjs")),
        settings: JSON.parse(read("active.json")),
        defaults: read("defaults.json"),
      };
    case "preserve":
      return read("settings.ini");
    default:
      return null;
  }
}

export function observe(w: Workspace, reply: string, before: Snapshot) {
  const { task } = w;
  let actual: unknown = null;
  let problem = "";
  const build = task.history?.repository ? compile(w) : undefined;
  try {
    const submitted = submissionFiles(task, reply, before, w.capture());
    if (submitted) actual = applyAndObserve(w, submitted, build);
    else if (task.id === "probe") actual = reply.trim();
  } catch (e) {
    if (e instanceof CandidateError) problem = e.message;
    else if (e instanceof SyntaxError || e instanceof z.ZodError)
      problem = "Invalid submission or missing regression case";
    else throw e;
  }
  const after = w.capture();
  const changed = [...new Set([...Object.keys(before.files), ...Object.keys(after.files)])].filter(
    (f) => after.files[f] !== before.files[f],
  );
  const needsCompiler = task.checks && task.kind !== "trace" && !problem;
  const observation: Evidence = {
    task: task.id,
    valid: !problem,
    ...(needsCompiler
      ? {
          compiled:
            !changed.some((file) =>
              addedSuppression(before.files[file] ?? "", after.files[file] ?? ""),
            ) && !(build ?? compile(w)).errors,
        }
      : {}),
    problem,
    actual,
    unchanged: changed.every((f) => task.allowed.includes(f)),
    index: before.index === after.index && before.untracked === after.untracked,
  };
  return { observation, changed, after };
}
