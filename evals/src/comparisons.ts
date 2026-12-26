import type { Row } from "./analysis.js";
import { comparable, median } from "./statistics.js";

export const levels = ["medium", "high", "xhigh"] as const;
const setup = (r: Row) => [r.harness, r.provider, r.profile].join(" · ");
export const slot = (r: Row) => JSON.stringify([r.task, r.repeat]);
function align(groups: Row[][]) {
  if (!groups.length) return [];
  const indexes = groups.map((group) => new Map(group.map((r) => [slot(r), r])));
  if (indexes.some((m, i) => m.size !== groups[i]!.length)) return [];
  const common = [...indexes[0]!.keys()].filter((k) => indexes.every((m) => m.has(k)));
  return common.length ? indexes.map((m) => common.map((k) => m.get(k)!)) : [];
}
function metrics(group: Row[]) {
  const passes = group.filter((r) => r.outcome === "passed").length;
  const times = group.map((r) => r.observed.ms);
  const costs = group.map((r) => r.observed.cost);
  const reasoning = group.map((r) => r.observed.reasoning);
  return {
    passes,
    rate: passes / group.length,
    latency: times.every((t) => t !== null) ? median(times) : null,
    cost: costs.every((t) => t !== null) ? costs.reduce((a, b) => a + b, 0) : null,
    tokens: reasoning.every((t) => t !== null) ? median(reasoning) : null,
  };
}

export function compareEfforts(data: Row[]) {
  return [...Map.groupBy(data, (r) => r.model + " · " + setup(r))]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, group]) => {
      const eligible = group.filter(comparable);
      const present = levels.filter((level) => eligible.some((r) => r.effort === level));
      const aligned = present.length
        ? align(present.map((level) => eligible.filter((r) => r.effort === level)))
        : [];
      const n = aligned[0]?.length ?? 0;
      const values = aligned.map(metrics);
      const changes = values.slice(1).map((b, i) => {
        const a = values[i]!;
        const previous = aligned[i]!;
        const next = aligned[i + 1]!;
        const rescued = previous.filter(
          (row, j) => row.outcome === "failed" && next[j]?.outcome === "passed",
        ).length;
        const regressed = rescued + a.passes - b.passes;
        const extraCost =
          a.cost !== null && b.cost !== null && b.passes > a.passes && b.cost > a.cost
            ? (b.cost - a.cost) / (b.passes - a.passes)
            : null;
        return { a, b, rescued, regressed, extraCost };
      });
      return {
        key,
        group,
        present,
        changes,
        n,
        values,
      };
    });
}
const complete = (r: Row) =>
  r.started && r.verified === "confirmed" && r.observed.status === "completed";
export const graded = (r: Row) => complete(r) && (r.grade === "passed" || r.grade === "failed");

export function compareInstructions(a: Row[], b: Row[]) {
  if ([a, b].some((list) => new Set(list.map(slot)).size !== list.length)) return;
  const n = new Set([...a, ...b].map(slot)).size;
  const beforeCompleted = a.filter(complete);
  const afterCompleted = b.filter(complete);
  const [left = [], right = []] = align([beforeCompleted, afterCompleted]);
  const matched = left.flatMap((r, i) =>
    graded(r) && graded(right[i]!) ? [[r, right[i]!] as const] : [],
  );
  const count = matched.length;

  const rescued = matched.filter(([x, y]) => x.grade === "failed" && y.grade === "passed").length;
  const lost = matched.filter(([x, y]) => x.grade === "passed" && y.grade === "failed").length;
  const passes = matched.filter(([x]) => x.grade === "passed").length;
  const behavior = { before: 0, after: 0, total: 0, pairs: 0 };
  for (const [x, y] of matched) {
    if (!x.behavior || !y.behavior || x.behavior.total !== y.behavior.total) continue;
    behavior.before += x.behavior.passed;
    behavior.after += y.behavior.passed;
    behavior.total += x.behavior.total;
    behavior.pairs++;
  }
  const ratings = Object.keys(a[0]?.qualityScores ?? {}).flatMap((criterion) => {
    const scores = left.flatMap((x, i) => {
      const l = x.qualityScores[criterion],
        r = right[i]?.qualityScores[criterion];
      return l == null || r == null ? [] : [r - l];
    });
    if (!scores.length) return [];
    return [
      {
        criterion,
        mean: scores.reduce((s, v) => s + v, 0) / scores.length,
        rated: scores.length,
      },
    ];
  });
  return {
    n,
    beforeCompleted: beforeCompleted.length,
    afterCompleted: afterCompleted.length,
    completed: left.length,
    stats: [left, right].map(metrics),
    ratings,
    behavior,
    changes: {
      count,
      passes,
      rescued,
      lost,
      ties: count - rescued - lost,
      delta: rescued - lost,
    },
  };
}

export function matchStrategies(data: Row[]) {
  const keys = [...new Set(data.map((r) => r.key))].sort((a, b) => a.localeCompare(b));
  if (new Set(data.map(setup)).size !== 1 || keys.length < 2) return;
  const usable = data.filter(comparable);
  const groups = align(keys.map((key) => usable.filter((r) => r.key === key)));
  return { keys, groups };
}

export function scoreRoutes(groups: Row[][], routes: Map<string, Row[]>, weights: number[]) {
  const baseline = groups[0]!;
  // align() puts every configuration in the same task/repetition order.
  const routed = baseline.map(({ category }, index) => routes.get(category)![index]!);
  const strategies = [...groups, routed].map(metrics);
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  const speed = relative("latency");
  const savings = relative("cost");

  return strategies.map((strategy, index) => ({
    ...strategy,
    score: preferenceScore([strategy.rate, speed[index] ?? null, savings[index] ?? null]),
  }));
  function relative(key: "latency" | "cost") {
    const values = strategies.map((strategy) => strategy[key]);
    if (!values.every((value) => value !== null)) return values.map(() => null);
    const best = Math.min(...values);
    return values.map((value) => (value === 0 ? 1 : best / value));
  }

  function preferenceScore(scores: (number | null)[]) {
    if (!totalWeight) return null;
    let total = 0;
    for (const [index, weight] of weights.entries()) {
      if (!weight) continue;
      const score = scores[index];
      if (score == null) return null;
      total += (100 * score * weight) / totalWeight;
    }
    return total;
  }
}
