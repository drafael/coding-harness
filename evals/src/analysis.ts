import { criteria, verification, type Options, type Ratings, type Result } from "./model.js";
import { all, instructionFiles } from "./catalog.js";
import { promptFor } from "./cases.js";
import { standard } from "./standard.js";

function outcomeFor(result: Result, rating: Ratings[string] | undefined) {
  if (result.observed.status !== "completed") return result.observed.status;
  if (result.grade === "inconclusive") return result.grade;
  if (rating?.decision === "fail") return "failed";
  if (result.grade === "pending" && rating?.decision === "pass") return "passed";
  return result.grade;
}

export function rows(results: Result[], reviews: Ratings) {
  const mixedProfiles = new Set(results.map((r) => r.profile)).size > 1;
  return results.map((r, index) => {
    const rating = reviews[r.id];
    const task = all.find((t) => t.id === r.task)!;
    return {
      ...r,
      sequence: index + 1,
      verified: verification(r),
      outcome: outcomeFor(r, rating),
      rating,
      question: promptFor(task, r.turns),
      history: task.history,
      difficulty: task.difficulty ?? "",
      workload:
        task.difficulty && task.allowed.includes("service.ts")
          ? "Multi-file TypeScript"
          : standard.includes(task) && task.allowed.includes("solution.ts")
            ? "TypeScript implementation"
            : task.category,
      expected: task.allowed.includes("output.json") ? task.rubric : "",
      instructionFiles: instructionFiles(r.profile, r.harness),
      qualityScores: Object.fromEntries(
        criteria.map((criterion, i) => [criterion, rating?.scores[i] ?? null]),
      ),
      key: [r.harness, r.model, r.effort, ...(mixedProfiles ? [r.profile] : [])].join(" · "),
    };
  });
}
export type Row = ReturnType<typeof rows>[number];

// Also embedded in the offline page. These functions must not depend on Node or imported values.
export function comparable(r: Row) {
  return r.verified === "confirmed" && (r.outcome === "passed" || r.outcome === "failed");
}

export function median(values: number[]) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid]! + sorted[Math.floor((sorted.length - 1) / 2)]!) / 2;
}
export function summarize(data: Row[]) {
  const groups = Map.groupBy(data, (d) => d.key);
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, list]) => {
      const done = list.filter((r) => r.observed.status === "completed");
      const times = done.flatMap((r) => r.observed.ms ?? []);
      const passed = list.filter((r) => r.outcome === "passed").length;
      const graded = passed + list.filter((r) => r.outcome === "failed").length;
      const started = list.filter((r) => r.started);
      const total =
        started.length && started.every((r) => r.observed.cost !== null)
          ? started.reduce((n, r) => n + r.observed.cost!, 0)
          : null;
      const rated = list.filter((r) => r.rating?.scores.some((n) => n !== null));
      const scores = rated.flatMap((r) => r.rating!.scores.filter((n) => n !== null));
      return {
        key,
        list,
        median: median(times),
        passed,
        graded,
        excluded: list.length - graded,
        started: started.length,
        completed: done.length,
        total,
        estimate: passed && total !== null ? total / passed : null,
        rated: rated.length,
        quality: scores.length ? scores.reduce((a, b) => a + b) / scores.length : null,
      };
    });
}
// Within a run, compare the same task and repetition, varying only one setting.
export function pairs(data: Row[]) {
  const groups = summarize(data.filter(comparable));
  const comparisons = [];
  for (const [i, a] of groups.entries()) {
    for (const b of groups.slice(i + 1)) {
      const left = a.list[0]!,
        right = b.list[0]!;
      if (
        (left.harness === right.harness && left.provider !== right.provider) ||
        left.turns !== right.turns ||
        [
          left.profile !== right.profile,
          left.harness !== right.harness,
          left.model !== right.model,
          left.effort !== right.effort,
        ].filter(Boolean).length !== 1
      )
        continue;
      const slot = (r: Row) => r.task + ":" + r.repeat;
      const index = new Map(b.list.map((r) => [slot(r), r]));
      if (index.size !== b.list.length || new Set(a.list.map(slot)).size !== a.list.length)
        continue;
      const matched = a.list.flatMap((r) => {
        const other = index.get(slot(r));
        return other
          ? [
              {
                left: r,
                right: other,
                task: r.task,
                repeat: r.repeat,
                category: r.category,
                leftPass: Number(r.outcome === "passed"),
                rightPass: Number(other.outcome === "passed"),
                leftMs: r.observed.ms,
                rightMs: other.observed.ms,
              },
            ]
          : [];
      });
      if (!matched.length) continue;
      const average = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
      const scores = [...Map.groupBy(matched, (m) => m.task)].map(([task, items]) => {
        const a = items.reduce((n, m) => n + m.leftPass, 0);
        const b = items.reduce((n, m) => n + m.rightPass, 0);
        return {
          task,
          a,
          b,
          count: items.length,
          gap: (a - b) / items.length,
        };
      });
      // Keep the seeded population independent of the evidence table sort order.
      const deltas = scores.sort((a, b) => a.task.localeCompare(b.task)).map((s) => s.gap);
      // Resample whole tasks, not individual repeats. Preserve the same range on regeneration.
      let interval: number[] | null = null;
      if (new Set(deltas).size > 1) {
        let seed = 42;
        const draws = Array.from({ length: 2000 }, () =>
          average(
            deltas.map(() => {
              seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
              return deltas[Math.floor((seed * deltas.length) / 2 ** 32)]!;
            }),
          ),
        ).sort((x, y) => x - y);
        interval = [draws[49]!, draws[1949]!];
      }
      comparisons.push({
        left: a.key,
        right: b.key,
        matched: matched.length,
        differences: scores
          .filter((s) => s.gap !== 0)
          .sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap) || x.task.localeCompare(y.task)),
        samples: matched,
        timings: matched.flatMap((m) =>
          m.leftMs === null || m.rightMs === null
            ? []
            : [{ ...m, leftMs: m.leftMs, rightMs: m.rightMs }],
        ),
        tasks: deltas.length,
        leftWins: deltas.filter((n) => n > 0).length,
        rightWins: deltas.filter((n) => n < 0).length,
        ties: deltas.filter((n) => n === 0).length,
        delta: average(deltas),
        interval,
      });
    }
  }
  return comparisons;
}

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
        (r) => r.harness === h && r.effort === level && r.profile === plan.profile,
      );
      const required = standard.length * plan.repeat;
      const usable = subset.filter(comparable);
      const keys = new Set(usable.map((r) => JSON.stringify([r.model, r.task, r.repeat])));
      const complete = plan.model.every((m) =>
        standard.every((task) => {
          for (let i = 1; i <= plan.repeat; i++)
            if (!keys.has(JSON.stringify([m, task.id, i]))) return false;
          return true;
        }),
      );
      if (!complete || subset.length !== 2 * required) {
        lines.push(
          label +
            "Inconclusive — need all " +
            2 * required +
            " confirmed, graded trials; found " +
            usable.length +
            ".",
        );
        continue;
      }
      const pair = pairs(usable)[0]!;
      const probability = Math.min(1, tests * signTest(pair.leftWins, pair.rightWins));
      const direction = Math.sign(pair.leftWins - pair.rightWins);
      const supported = probability <= 0.05 && direction * pair.delta > 0;
      const lead = direction > 0 ? pair.left : pair.right;
      const verdict = supported ? "Task advantage on this suite: " + lead : "Inconclusive";
      lines.push(
        label +
          verdict +
          ". " +
          pair.left +
          " vs. " +
          pair.right +
          ": " +
          pair.leftWins +
          " vs. " +
          pair.rightWins +
          " task wins, " +
          pair.ties +
          " ties. Adjusted p = " +
          probability.toPrecision(3) +
          ".",
      );
    }
  return lines;
}
