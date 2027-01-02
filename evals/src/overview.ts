import type { Row } from "./analysis.js";
import type { Configuration, Selection } from "./panels.js";
import { median } from "./statistics.js";
import { esc, pp, precise, rate, seconds, section, table, unique } from "./report-format.js";

export function overviewPanel(selection: Selection) {
  const { data, parts, comparison, plots } = selection;
  const autonomous = data.some((row) => row.turns);
  const summary = table(
    [
      "Configuration",
      "Pass / graded",
      "Excluded",
      "Pass / started",
      "Completed",
      "Median",
      "Quality · coverage",
    ],
    parts.map(summaryRow),
  );
  return [
    autonomous ? agentActivity(parts) : "",
    difficultyBreakdown(data, parts, autonomous),
    comparison?.decision,
    overviewMetrics(selection),
    plots?.overview,
    section(
      "Results by requested configuration",
      "Graded = pass or fail. Excluded includes pending human review. Quality is the mean of available 0–4 rubric scores; coverage counts rated trials.",
      summary,
    ),
    trialOutcomes(selection),
  ].join("");
}

function summaryRow(summary: Configuration) {
  return `
  <tr>
    <th>${esc(summary.key)}</th>
    <td>${rate(summary.passed, summary.graded)}</td>
    <td>${summary.excluded}</td>
    <td>${rate(summary.passed, summary.started)}</td>
    <td>${rate(summary.completed, summary.started)}</td>
    <td>${seconds(summary.median)}</td>
    <td>${summary.quality?.toFixed(1) ?? "—"} · ${summary.rated}/${summary.list.length}</td>
  </tr>`;
}

function agentActivity(parts: Configuration[]) {
  const rows = parts.map(({ list, key }) => {
    const runs = list.filter((row) => row.started);
    const turns = runs.flatMap((row) => row.observed.turns ?? []);
    const edited = runs.filter((row) => row.changed.length > 0);
    const limited = runs.filter((row) => row.observed.status === "turn-limit");
    const tests = runs.map((row) =>
      row.observed.actions.filter((action) => action.startsWith("test: ")),
    );
    const tested = tests.filter((actions) => actions.length > 0);
    const failed = tested.filter((actions) => actions.some((action) => action !== "test: passed"));
    const recovered = failed.filter((actions) => {
      const firstFailure = actions.findIndex((action) => action !== "test: passed");
      return actions.lastIndexOf("test: passed") > firstFailure;
    });

    return `<tr>
      <th>${esc(key)}</th>
      <td>${median(turns) ?? "—"}</td>
      <td>${rate(edited.length, runs.length)}</td>
      <td>${rate(tested.length, runs.length)}</td>
      <td>${rate(recovered.length, failed.length)}</td>
      <td>${rate(limited.length, runs.length)}</td>
    </tr>`;
  });
  return section(
    "Autonomous runs · tool use and recovery",
    "Counts are per started trial. Recovery means a failed public check followed by a passing public check, not necessarily a correct final patch. See Evidence for the sequence.",
    table(
      [
        "Configuration",
        "Median turns",
        "Edited",
        "Ran tests",
        "Recovered / saw failure",
        "Hit turn limit",
      ],
      rows,
    ),
  );
}

function difficultyBreakdown(data: Row[], parts: Configuration[], autonomous: boolean) {
  const levels = unique(data.map((row) => row.difficulty).filter(Boolean));
  if (!levels.length) return "";

  const rows = parts.flatMap((part) => levels.map((level) => difficultyRow(part, level)));
  return section(
    autonomous
      ? "Autonomous pilot · checks by difficulty"
      : "Advanced pilot · checks by difficulty",
    "Difficulty labels are provisional. Each task has four behavior checks. A pass also requires correct file scope and, for repairs, strict compilation. Partial credit never overrides a failure.",
    table(
      ["Configuration", "Difficulty", "Trials passed / graded", "Behavior checks", "Ungraded"],
      rows,
    ),
  );
}

function difficultyRow(part: Configuration, level: string) {
  const selected = part.list.filter((row) => row.difficulty === level);
  if (!selected.length) return "";

  const graded = selected.filter((row) => row.outcome === "passed" || row.outcome === "failed");
  const passes = graded.filter((row) => row.outcome === "passed").length;
  const scores = graded.flatMap((row) => row.behavior ?? []);
  const passedChecks = scores.reduce((sum, score) => sum + score.passed, 0);
  const totalChecks = scores.reduce((sum, score) => sum + score.total, 0);
  const progress = totalChecks
    ? `<div class="track"><i class="series0" style="width:${(100 * passedChecks) / totalChecks}%"></i></div>`
    : "";

  return `<tr>
    <th>${esc(part.key)}</th>
    <td>${esc(level)}</td>
    <td>${rate(passes, graded.length)}</td>
    <td>${rate(passedChecks, totalChecks)}${progress}</td>
    <td>${selected.length - graded.length}</td>
  </tr>`;
}

function overviewMetrics({ parts, name, fullyMatched, allTimed }: Selection) {
  if (parts.length !== 2) return "";
  return section(
    "At a glance",
    "Selected trials by requested configuration. Each chart starts at zero. Times include startup and transport. Costs are estimates, not charges.",
    '<div class="metrics">' +
      metric(
        "Pass rate · graded",
        parts.map((p) => (p.graded ? p.passed / p.graded : null)),
        (v) => (100 * v).toFixed(1) + "%",
        (lo, hi) => pp(hi - lo) + " apart",
        1,
      ) +
      metric(
        "Median completion",
        parts.map((p) => p.median),
        precise,
        (lo, hi) => (allTimed ? precise(hi - lo) + " apart" : ""),
      ) +
      metric(
        "Estimated total · USD",
        parts.map((p) => p.total),
        (v) => "$" + Number(v.toPrecision(4)),
        (lo, hi) => (lo > 0 ? (hi / lo).toFixed(1) + "× cost ratio" : ""),
      ) +
      "</div>",
  );

  function metric(
    title: string,
    values: (number | null)[],
    format: (n: number) => string,
    difference: (low: number, high: number) => string,
    ceiling?: number,
  ) {
    const [a, b] = values;
    const max = ceiling ?? (Math.max(...values.map((v) => v ?? 0)) || 1);
    const caption =
      fullyMatched && a != null && b != null ? difference(Math.min(a, b), Math.max(a, b)) : "";
    const bars = values
      .map(
        (v, i) =>
          `<div class="metric-row">${name(i)}<strong>${v === null ? "Unknown" : format(v)}</strong></div>
      <div class="track" aria-hidden="true">${v === null ? "" : `<i class="series${i}" style="width:${(100 * v) / max}%"></i>`}</div>`,
      )
      .join("");
    return `<div><h3>${title}</h3>${bars}<strong>${caption}</strong></div>`;
  }
}

function trialOutcomes({ data, parts }: Selection) {
  const counts = unique(data.map((row) => row.outcome));
  const bars = parts
    .map((part) => {
      const segments = counts.map((outcome) => {
        const count = part.list.filter((r) => r.outcome === outcome).length;
        if (!count) return "";
        const status = esc(outcome);
        return `<button data-key="${esc(part.key)}" data-outcome="${status}"
      class="${status}" style="flex:${count}" title="${status}"
      aria-label="${esc(part.key)} ${status} ${count}">${count}</button>`;
      });
      return `<div class="plot"><b>${esc(part.key)}</b><div class="bar">${segments.join("")}</div></div>`;
    })
    .join("");
  const legend = counts
    .map((outcome) => `<span class="tag ${esc(outcome)}">${esc(outcome)}</span>`)
    .join(" ");
  return section("Trial outcomes", "Select a segment to inspect those trials.", legend + bars);
}
