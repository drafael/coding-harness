import type { Row } from "./analysis.js";
import { median, summarize, pairs } from "./statistics.js";
import { insights } from "./insights.js";
import { reasoningPanel, instructionsPanel, simulatorPanel } from "./dashboard.js";
import { overviewPanel } from "./overview.js";
import { diagnostics } from "./diagnostics.js";
import { esc, seconds, precise, pp, rate, unique, color, section, table } from "./report-format.js";

export type Configuration = ReturnType<typeof summarize>[number];
export type Selection = ReturnType<typeof reportSelection>;

const filters = [
  "harness",
  "model",
  "effort",
  "profile",
  "workload",
  "difficulty",
  "category",
  "outcome",
  "verified",
  "task",
  "key",
] as const;

export type Filter = (typeof filters)[number];
export function filtersFor(data: Row[]) {
  return filters.filter((field) => field !== "difficulty" || data.some((row) => row.difficulty));
}

function reportSelection(data: Row[]) {
  const parts = summarize(data);
  const comparisons = pairs(data);
  const headToHead = parts.length === 2 ? comparisons[0] : undefined;
  const fullyMatched = headToHead && headToHead.matched * 2 === data.length;
  const allTimed = headToHead && headToHead.timings.length === headToHead.matched;
  const sameSetup = data.every(
    (r) =>
      r.harness === data[0]!.harness &&
      r.effort === data[0]!.effort &&
      r.profile === data[0]!.profile,
  );
  const name = (i: number) => esc(sameSetup ? parts[i]!.list[0]!.model : parts[i]!.key);
  const comparison = headToHead ? insights(headToHead, [name(0), name(1)]) : null;
  const plots = headToHead ? diagnostics(headToHead, [name(0), name(1)]) : null;
  return { data, parts, comparisons, headToHead, fullyMatched, allTimed, name, comparison, plots };
}

export function render(data: Row[], biased = false) {
  if (!data.length)
    return '<p role="status">No matching trials. Reset the filters to see the full run.</p>';

  const selection = reportSelection(data);
  const panel = (id: string, body: string) =>
    `<div id="panel-${id}" data-panel="${id}">${body}</div>`;

  return [
    selectionSummary(selection),
    panel("Overview", overviewPanel(selection)),
    panel("Reasoning", reasoningPanel(data)),
    panel(
      "Instructions",
      biased
        ? "<section>Clear the outcome and verification filters to compare instructions without selecting on the result.</section>"
        : instructionsPanel(data),
    ),
    panel("Correctness", correctnessPanel(selection)),
    panel("Performance", performancePanel(selection)),
    panel("Efficiency", efficiencyPanel(selection)),
    panel("Simulator", simulatorPanel(data)),
    panel(
      "Evidence",
      section(
        "Trial evidence",
        "Sort using the controls above. Expand a row for the task, answer, timings, checks and available usage. Missing values are unknown. Token definitions differ between hosts.",
        table(["Task", "Configuration", "Outcome", "Time", "Telemetry"], data.map(evidenceRow)),
      ),
    ),
  ].join("");
}

function selectionSummary({ data, parts }: Selection) {
  const count = (status: Row["verified"]) => data.filter((row) => row.verified === status).length;
  const trials = data.length === 1 ? "trial" : "trials";
  const hint =
    parts.length > 2
      ? "<p>Choose a head-to-head pair to see detailed comparisons. Use Reasoning to compare effort levels and Instructions to compare guidance within a model.</p>"
      : "";
  return [
    `<h2 aria-live="polite">${data.length} ${trials} · `,
    `${count("confirmed")} confirmed · `,
    `${count("unconfirmed")} unconfirmed · `,
    `${count("mismatch")} mismatched</h2>`,
    hint,
  ].join("");
}

function correctnessPanel(selection: Selection) {
  const { comparisons, comparison, plots } = selection;
  const matched = comparisons.map((pair) => matchSummary(pair, selection)).join("");
  const rates = section(
    "Matched pass rates",
    "Each task counts once across confirmed, graded pairs. Bars extend toward the higher pass rate. Gaps are in percentage points (pp). Select a task to see its trials. Ties do not prove equivalence.",
    matched ? matched + (comparison?.evidence ?? "") : "No eligible pairs in this selection.",
  );
  return rates + (plots?.correctness ?? "") + consistency(selection);
}

function matchSummary(pair: Selection["comparisons"][number], { headToHead, name }: Selection) {
  const left = headToHead ? name(0) : esc(pair.left);
  const right = headToHead ? name(1) : esc(pair.right);
  const interval = pair.interval
    ? " (95% resampled range " + pair.interval.map(pp).join(" to ") + ")"
    : " (no observed variation; uncertainty not estimated)";
  const gaps = pair.differences.map((score) => {
    const side = score.gap > 0 ? 0 : 1;
    const gap = Math.abs(score.gap);
    return `<tr>
      <th><button data-task="${esc(score.task)}">${esc(score.task)}</button></th>
      <td>${score.a}/${score.count}</td>
      <td><div class="gap" aria-hidden="true"><i class="series${side}" style="width:${50 * gap}%"></i></div></td>
      <td>${score.b}/${score.count}</td>
      <td>${side === 0 ? left : right} +${pp(gap)}</td>
    </tr>`;
  });
  const gapTable = gaps.length
    ? `<div class="scroll"><table>
    <thead><tr>
      <th>Tasks with a gap</th><th>${left}</th>
      <th class="axis"><div class="ticks"><span>100 pp</span><span>0</span><span>100 pp</span></div></th>
      <th>${right}</th><th>Higher pass rate</th>
    </tr></thead>
    <tbody>${gaps.join("")}</tbody>
  </table></div>`
    : "";

  return `<div class="match">
    <div class="split">
      <b>${left} · ${pair.leftWins} won</b>
      <span>${pair.ties} tied</span>
      <b>${right} · ${pair.rightWins} won</b>
    </div>
    <div class="track votes" aria-hidden="true">
      <i class="series0" style="flex:${pair.leftWins}"></i>
      <i style="flex:${pair.ties}"></i>
      <i class="series1" style="flex:${pair.rightWins}"></i>
    </div>
    <p>${pair.matched} matched pairs across ${pair.tasks} tasks · ${left} minus ${right}: <b>${pp(pair.delta)}</b>
    ${interval}</p>
    ${gapTable}
  </div>`;
}

function consistency({ data, parts }: Selection) {
  const tasks = unique(data.map((row) => row.task));
  const failures = Map.groupBy(
    data.filter((r) => r.outcome === "failed"),
    (r) => r.task,
  );
  const breakdown = [...failures]
    .sort((a, b) => b[1].length - a[1].length)
    .map(
      ([task, items]) =>
        `<button class="failed" data-task="${esc(task)}" data-outcome="failed">${esc(task)} · ${items.length} failed</button>`,
    )
    .join(" ");
  function repeatBadge(row: Row) {
    const status = esc(row.outcome);
    const mark = row.outcome === "passed" ? "✓" : row.outcome === "failed" ? "✕" : status;
    return `<span class="${status}" title="Trial ${row.repeat}: ${status}">#${row.repeat} ${mark}</span>`;
  }

  function taskCell(part: Configuration, task: string) {
    const items = part.list.filter((r) => r.task === task).sort((a, b) => a.repeat - b.repeat);
    if (!items.length) return "<td>—</td>";
    const outcomes = unique(items.map((r) => r.outcome));
    const uniform = outcomes.length === 1;
    const status = uniform ? esc(outcomes[0]) : "mixed";
    const title = uniform
      ? status
      : `${items.filter((r) => r.outcome === "passed").length} / ${items.length} passed`;
    const badges =
      items.length > 1 ? `<span class="repeats">${items.map(repeatBadge).join("")}</span>` : "";
    return `<td><button data-key="${esc(part.key)}" data-task="${esc(task)}" class="${status}">${title}${badges}</button></td>`;
  }

  const taskRows = tasks
    .sort((a, b) => (failures.get(b)?.length ?? 0) - (failures.get(a)?.length ?? 0))
    .map(
      (task) =>
        `<tr><th>${esc(task)}</th>${parts.map((part) => taskCell(part, task)).join("")}</tr>`,
    );
  const heat = `<div class="scroll"><table>
  <thead><tr><th>Task</th>${parts.map((p) => `<th>${esc(p.key)}</th>`).join("")}</tr></thead>
  <tbody>${taskRows.join("")}</tbody>
</table></div>`;
  return section(
    "Consistency and failures",
    `Tasks with failures: ${failures.size} of ${tasks.length}. Select a failure count to inspect missed checks, or a cell for all selected repetitions. ✓ pass · ✕ fail.`,
    breakdown + heat,
  );
}

function performancePanel({ data, parts, comparison, headToHead, name, plots }: Selection) {
  const max = Math.max(1, ...data.map((row) => row.observed.ms ?? 0));
  const position = (ms: number) => 10 + (580 * ms) / max;
  const latency = parts
    .map((part, index) => {
      const dots = part.list.map((row) => {
        const { ms, status } = row.observed;
        if (ms === null || status !== "completed") return "";
        return `<circle cx="${position(ms)}" cy="15" r="6" fill="${color(index)}" opacity=".65">
      <title>${esc(row.task)} ${seconds(ms)}</title>
    </circle>`;
      });
      const marker =
        part.median === null
          ? ""
          : `<path d="M${position(part.median)} 2v26" stroke="#142b44" stroke-width="3"/>`;
      const time = seconds(part.median);
      return `<div class="plot"><b>${esc(part.key)}</b><svg viewBox="0 0 600 30" role="img" aria-label="Completion times, median ${time}">
    <path d="M10 15H590" stroke="#a3b3bc"/>${dots.join("")}${marker}
  </svg>${time}</div>`;
    })
    .join("");
  return [
    comparison?.speed,
    headToHead ? categoryTimes(headToHead, name) : "",
    plots?.performance,
    section(
      "Completion time",
      "Dots are completed trials. Vertical lines mark medians. Shared range: 0 to " +
        seconds(max) +
        ".",
      latency,
    ),
  ].join("");
}

function categoryTimes(c: Selection["comparisons"][number], name: Selection["name"]) {
  if (!c.timings.length) return "";
  const categories = [...Map.groupBy(c.timings, (m) => m.category)]
    .map(([category, group]) => {
      const a = median(group.map((m) => m.leftMs))!;
      const b = median(group.map((m) => m.rightMs))!;
      return { category, a, b, n: group.length };
    })
    .sort(
      (x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b) || x.category.localeCompare(y.category),
    );
  const max = Math.max(...categories.flatMap((k) => [k.a, k.b])) || 1;
  const lines = categories
    .map(
      ({ category, a, b, n }) =>
        `<tr class="timing"><th><button data-category="${esc(category)}">${esc(category)}</button></th><td>${n}</td>
      <td>${precise(a)}</td>
      <td><div class="range" aria-hidden="true" style="--a:${(100 * a) / max}%;--b:${(100 * b) / max}%"><i></i></div></td>
      <td>${precise(b)}</td>
      <td>${a === b ? "Equal" : name(a < b ? 0 : 1) + " by " + precise(Math.abs(a - b))}</td></tr>`,
    )
    .join("");
  return section(
    "Median completion by category",
    `${c.timings.length} of ${c.matched} matched pairs have both times. The leftmost dot marks the shorter time. Select a category to compare its results.`,
    `<div class="scroll"><table><thead><tr><th>Category</th><th>Pairs</th><th><i class="dot"></i>${name(0)}</th>
     <th class="axis"><div class="ticks"><span>0</span><span>${precise(max)}</span></div></th><th><i class="dot solid"></i>${name(1)}</th><th>Lower median</th></tr></thead><tbody>${lines}</tbody></table></div>`,
  );
}

function efficiencyPanel({ parts, fullyMatched, comparison, plots }: Selection) {
  const cost = fullyMatched ? "" : estimatedCosts(parts);
  return [comparison?.resources, cost, plots?.efficiency].join("");
}

function estimatedCosts(parts: Configuration[]) {
  // Keep the colors aligned with the full list, including configurations missing prices.
  const priced = parts.flatMap((part, index) =>
    part.estimate === null ? [] : [{ ...part, estimate: part.estimate, fill: color(index) }],
  );
  function costChart() {
    if (!priced.length) return "No comparable cost data.";
    const peak = Math.max(...priced.map((p) => p.estimate)) || 1;
    const dots = priced.map((p) => {
      const x = 60 + (550 * p.estimate) / peak;
      const y = 138 - (120 * p.passed) / p.graded;
      return `<circle cx="${x}" cy="${y}" r="7" fill="${p.fill}"><title>${esc(p.key)} n=${p.graded}</title></circle>`;
    });
    const labels = priced.map(
      (p) =>
        `<div><span style="color:${p.fill}">●</span> ${esc(p.key)} · $${p.estimate.toFixed(4)} · ${rate(p.passed, p.graded)}</div>`,
    );
    return `<svg viewBox="0 0 650 164" role="img" aria-label="Estimated USD per pass versus pass rate">
    <path d="M60 15V138H630" fill="none" stroke="#667"/>
    <text x="5" y="20">100%</text><text x="20" y="138">0%</text><text x="60" y="160">$0</text><text x="520" y="160">$${peak.toFixed(4)}</text>
    ${dots.join("")}
  </svg>${labels.join("")}`;
  }
  const omitted = parts.length - priced.length;
  return section(
    "Pass rate vs. estimated cost per pass",
    "Pi price-table estimates, not billed charges. Includes unsuccessful attempts and pending reviews. Estimates are provisional until review. " +
      omitted +
      (omitted === 1 ? " configuration" : " configurations") +
      " omitted for missing cost or no passes.",
    costChart(),
  );
}

function evidenceRow(row: Row) {
  const observed = row.observed;
  const info = JSON.stringify(
    {
      requested: [row.provider, row.model, row.effort],
      profile: row.profile,
      originalGrade: row.grade,
      instructionFiles: row.instructionFiles,
      observed: [observed.provider, observed.model, observed.effort],
      firstTextMs: observed.firstMs,
      wallMs: observed.ms,
      input: observed.input,
      output: observed.output,
      cachedInput: observed.cache,
      reasoningTokens: observed.reasoning,
      estimatedUSD: observed.cost,
      history: row.history,
      turnLimit: row.turns,
      assistantTurns: observed.turns,
      tools: observed.actions,
      changed: row.changed,
      behavior: row.behavior,
      human: row.rating ?? "not rated",
    },
    null,
    2,
  );
  const details = [
    ...row.checks,
    observed.detail,
    row.expected,
    row.question,
    observed.answer,
    info,
  ]
    .filter(Boolean)
    .join("\n\n");
  return `<tr data-sequence="${row.sequence}">
      <td>${esc(row.task)} #${row.repeat}</td>
      <td>${esc(row.key)}</td>
      <td>${esc(row.outcome)}</td>
      <td>${seconds(observed.ms)}</td>
      <td><details><summary>${esc(row.verified)} · details</summary><pre>${esc(details)}</pre></details></td>
    </tr>`;
}
