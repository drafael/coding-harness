import type { Row } from "./analysis.js";

// Shared by the Node renderer and the offline dashboard.
export function confirmedCompletion(row: Row) {
  return row.started && row.observed.status === "completed" && row.verified === "confirmed";
}

export function comparable(row: Row) {
  return confirmedCompletion(row) && (row.outcome === "passed" || row.outcome === "failed");
}

export function taskSlot(row: Row) {
  return JSON.stringify([row.task, row.repeat]);
}

// Compare only slots shared by every group, in the first group's order.
// A duplicate makes the match ambiguous, even if both rows have the same grade.
export function align(groups: Row[][]) {
  const indexes = groups.map((group) => new Map(group.map((row) => [taskSlot(row), row])));
  const [first] = indexes;
  if (!first || indexes.some((index, i) => index.size !== groups[i]!.length)) return [];
  const common = [...first.keys()].filter((key) => indexes.every((index) => index.has(key)));
  if (!common.length) return [];
  return indexes.map((index) => common.map((key) => index.get(key)!));
}

function configurations(data: Row[]) {
  return [...Map.groupBy(data, (row) => row.key)]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, list]) => ({ key, list }));
}

export function median(values: number[]) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid]! + sorted[Math.floor((sorted.length - 1) / 2)]!) / 2;
}

export function summarize(data: Row[]) {
  return configurations(data).map(({ key, list }) => {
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
  const groups = configurations(data.filter(comparable));
  type Configuration = (typeof groups)[number];

  function differsByOneSetting(left: Row, right: Row) {
    if (left.turns !== right.turns) return false;
    if (left.harness === right.harness && left.provider !== right.provider) return false;

    const settings = ["profile", "harness", "model", "effort"] as const;
    return settings.filter((key) => left[key] !== right[key]).length === 1;
  }

  function matchTrials(left: Row[], right: Row[]) {
    const [before, after] = align([left, right]);
    if (!before || !after) return [];
    return before.map((row, index) => {
      const other = after[index]!;
      return {
        left: row,
        right: other,
        task: row.task,
        repeat: row.repeat,
        category: row.category,
        leftPass: Number(row.outcome === "passed"),
        rightPass: Number(other.outcome === "passed"),
        leftMs: row.observed.ms,
        rightMs: other.observed.ms,
      };
    });
  }

  function average(values: number[]) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }

  // Resample whole tasks with a fixed seed so regenerated reports agree.
  function bootstrapInterval(gaps: number[]) {
    if (new Set(gaps).size < 2) return null;
    let seed = 42;
    function sampleGap() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return gaps[Math.floor((seed * gaps.length) / 2 ** 32)]!;
    }

    const draws = Array.from({ length: 2000 }, () => average(gaps.map(sampleGap)));
    draws.sort((a, b) => a - b);
    // Nearest ranks for the 2.5th and 97.5th percentiles of 2,000 draws.
    return [draws[49]!, draws[1949]!];
  }

  function compare(left: Configuration, right: Configuration) {
    if (!differsByOneSetting(left.list[0]!, right.list[0]!)) return;
    const matches = matchTrials(left.list, right.list);
    if (!matches.length) return;

    const byTask = Map.groupBy(matches, (match) => match.task);
    const scores = [...byTask].map(([task, trials]) => {
      const a = trials.reduce((sum, trial) => sum + trial.leftPass, 0);
      const b = trials.reduce((sum, trial) => sum + trial.rightPass, 0);
      return { task, a, b, count: trials.length, gap: (a - b) / trials.length };
    });

    // Keep the seeded population independent of the evidence table sort order.
    scores.sort((a, b) => a.task.localeCompare(b.task));
    const gaps = scores.map((score) => score.gap);
    const differences = scores.filter((score) => score.gap !== 0);
    differences.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));

    return {
      left: left.key,
      right: right.key,
      matched: matches.length,
      differences,
      samples: matches,
      timings: matches.flatMap((match) => {
        const { leftMs, rightMs } = match;
        if (leftMs === null || rightMs === null) return [];
        return [{ ...match, leftMs, rightMs }];
      }),
      tasks: gaps.length,
      leftWins: gaps.filter((gap) => gap > 0).length,
      rightWins: gaps.filter((gap) => gap < 0).length,
      ties: gaps.filter((gap) => gap === 0).length,
      delta: average(gaps),
      interval: bootstrapInterval(gaps),
    };
  }

  const comparisons = [];
  for (const [index, left] of groups.entries()) {
    for (const right of groups.slice(index + 1)) {
      const comparison = compare(left, right);
      if (comparison) comparisons.push(comparison);
    }
  }
  return comparisons;
}
