import { criteria, verification, type Options, type Ratings, type Result } from "./model.js";
import { allTasks, taskFor, instructionFiles } from "./catalog.js";
import { promptFor, type Task } from "./cases.js";
import { standard } from "./standard.js";
import { comparable, pairs } from "./statistics.js";

function outcomeFor(result: Result, rating: Ratings[string] | undefined) {
  if (!result.started && result.observed.status === "completed") return "inconclusive";
  if (result.observed.status !== "completed") return result.observed.status;
  if (result.grade === "inconclusive") return result.grade;
  if (rating?.decision === "fail") return "failed";
  if (result.grade === "pending" && rating?.decision === "pass") return "passed";
  return result.grade;
}

export function rows(
  results: Result[],
  reviews: Ratings,
  prompts?: Record<string, string>,
  fixtures: Task[] = allTasks(),
) {
  const mixedProfiles = new Set(results.map((r) => r.profile)).size > 1;
  return results.map((r, index) => {
    const rating = reviews[r.id];
    const task = taskFor(r.task, fixtures);
    return {
      ...r,
      sequence: index + 1,
      verified: verification(r),
      outcome: outcomeFor(r, rating),
      rating,
      question: prompts?.[task.id] ?? promptFor(task, r.turns),
      rubric: task.rubric,
      history: task.history,
      difficulty: task.difficulty ?? "",
      workload:
        task.kind === "repair"
          ? "Multi-file TypeScript"
          : task.kind === "implementation"
            ? "TypeScript implementation"
            : task.category,
      expected: task.kind === "trace" ? task.rubric : "",
      instructionFiles: instructionFiles(r.profile, r.harness),
      qualityScores: Object.fromEntries(
        criteria.map((criterion, i) => [criterion, rating?.scores[i] ?? null]),
      ),
      key: [r.harness, r.model, r.effort, ...(mixedProfiles ? [r.profile] : [])].join(" · "),
    };
  });
}
export type Row = ReturnType<typeof rows>[number];

// Two-sided sign test. One vote per task, even with repeated attempts.
// A run-level conclusion must never depend on an interactive filter.
function signTest(a: number, b: number) {
  const n = a + b;
  let term = 2 ** -n,
    tail = term;
  for (let i = 1; i <= Math.min(a, b); i++) {
    term = (term * (n - i + 1)) / i;
    tail += term;
  }
  return Math.min(1, 2 * tail);
}

function hasAllTrials(usable: Row[], plan: Options) {
  const keys = new Set(usable.map((row) => JSON.stringify([row.model, row.task, row.repeat])));
  for (const model of plan.model) {
    for (const task of standard) {
      for (let repeat = 1; repeat <= plan.repeat; repeat++) {
        if (!keys.has(JSON.stringify([model, task.id, repeat]))) return false;
      }
    }
  }
  return true;
}

function taskVerdict(pair: ReturnType<typeof pairs>[number], tests: number) {
  const probability = Math.min(1, tests * signTest(pair.leftWins, pair.rightWins));
  const direction = Math.sign(pair.leftWins - pair.rightWins);
  const supported = probability <= 0.05 && direction * pair.delta > 0;
  const lead = direction > 0 ? pair.left : pair.right;
  const verdict = supported ? "Task advantage on this suite: " + lead : "Inconclusive";
  return `${verdict}. ${pair.left} vs. ${pair.right}: ${pair.leftWins} vs. ${pair.rightWins} task wins, ${pair.ties} ties. Adjusted p = ${probability.toPrecision(3)}.`;
}

export function conclusions(data: Row[], plan: Options): string[] {
  if (plan.suite !== "standard" || Array.isArray(plan.profile)) return [];
  if (plan.model.length !== 2)
    return ["Descriptive only. Plan exactly two models for a head-to-head comparison."];
  const tests = plan.harness.length * plan.effort.length;
  const lines: string[] = [];
  for (const h of plan.harness)
    for (const level of plan.effort) {
      const label = h + " · " + level + ": ";
      const subset = data.filter(
        (r) =>
          r.harness === h &&
          r.effort === level &&
          r.profile === plan.profile &&
          r.turns === plan.turns,
      );
      const required = 2 * standard.length * plan.repeat;
      const usable = subset.filter(comparable);
      if (subset.length !== required || !hasAllTrials(usable, plan)) {
        lines.push(
          `${label}Inconclusive — need all ${required} confirmed, graded trials; found ${usable.length}.`,
        );
        continue;
      }
      const [pair] = pairs(usable);
      lines.push(
        label +
          (pair?.matched === required / 2
            ? taskVerdict(pair, tests)
            : "Inconclusive — incompatible trial settings."),
      );
    }
  return lines;
}
