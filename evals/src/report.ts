import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  criteria,
  digest,
  options,
  type Options,
  trial,
  ratings,
  result,
  shuffle,
  verification,
  type Ratings,
  type Result,
} from "./model.js";
import { all, instructionFiles, suites } from "./runner.js";
import { promptFor } from "./cases.js";
import { standard } from "./standard.js";
import { upstreamPilot } from "./upstream.js";
import { autonomousPilot } from "./autonomous.js";
import { insights as buildInsights } from "./insights.js";
import {
  dashboard as buildDashboard,
  diagnostics as buildDiagnostics,
  toleranceBars as buildTolerance,
} from "./dashboard.js";

// Keep the name used by render.toString() local even under Vitest's import transform.
const insights = buildInsights;
const dashboard = buildDashboard,
  diagnostics = buildDiagnostics,
  toleranceBars = buildTolerance;

function outcomeFor(result: Result, rating: Ratings[string] | undefined) {
  if (result.observed.status !== "completed") return result.observed.status;
  if (rating?.decision === "fail") return "failed";
  if (result.grade === "pending" && rating?.decision === "pass")
    return "passed";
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
      key: [
        r.harness,
        r.model,
        r.effort,
        ...(mixedProfiles ? [r.profile] : []),
      ].join(" · "),
    };
  });
}
type Row = ReturnType<typeof rows>[number];

// These functions are also embedded verbatim in the offline document.
function esc(value: unknown) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
function median(values: number[]) {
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
      const rated = list.filter((r) =>
        r.rating?.scores.some((n) => n !== null),
      );
      const scores = rated.flatMap((r) =>
        r.rating!.scores.filter((n) => n !== null),
      );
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
        quality: scores.length
          ? scores.reduce((a, b) => a + b) / scores.length
          : null,
      };
    });
}
// Within a run, compare the same task and repetition, varying only one setting.
export function pairs(data: Row[]) {
  const groups = summarize(
    data.filter(
      (r) =>
        r.verified === "confirmed" &&
        (r.outcome === "passed" || r.outcome === "failed"),
    ),
  );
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
      if (
        index.size !== b.list.length ||
        new Set(a.list.map(slot)).size !== a.list.length
      )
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
      const scores = [...Map.groupBy(matched, (m) => m.task)].map(
        ([task, items]) => {
          const a = items.reduce((n, m) => n + m.leftPass, 0);
          const b = items.reduce((n, m) => n + m.rightPass, 0);
          return {
            task,
            a,
            b,
            count: items.length,
            gap: (a - b) / items.length,
          };
        },
      );
      const deltas = scores.map((s) => s.gap);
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
          .sort(
            (x, y) =>
              Math.abs(y.gap) - Math.abs(x.gap) || x.task.localeCompare(y.task),
          ),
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
    return [
      "Descriptive only. Plan exactly two models for a head-to-head comparison.",
    ];
  const tests = plan.harness.length * plan.effort.length;
  const lines: string[] = [];
  for (const h of plan.harness)
    for (const level of plan.effort) {
      const label = h + " · " + level + ": ";
      const subset = data.filter(
        (r) =>
          r.harness === h && r.effort === level && r.profile === plan.profile,
      );
      const required = standard.length * plan.repeat;
      const usable = subset.filter(
        (r) =>
          r.verified === "confirmed" &&
          (r.outcome === "passed" || r.outcome === "failed"),
      );
      const keys = new Set(
        usable.map((r) => JSON.stringify([r.model, r.task, r.repeat])),
      );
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
      const probability = Math.min(
        1,
        tests * signTest(pair.leftWins, pair.rightWins),
      );
      const direction = Math.sign(pair.leftWins - pair.rightWins);
      const supported = probability <= 0.05 && direction * pair.delta > 0;
      const lead = direction > 0 ? pair.left : pair.right;
      const verdict = supported
        ? "Task advantage on this suite: " + lead
        : "Inconclusive";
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

function render(data: Row[], biased = false) {
  if (!data.length)
    return '<p role="status">No matching trials. Reset the filters to see the full run.</p>';
  const parts = summarize(data);
  const seconds = (n: number | null) =>
    n === null ? "—" : (n / 1000).toFixed(1) + "s";
  const rate = (p: number, n: number) =>
    n ? p + "/" + n + " · " + Number(((p * 100) / n).toFixed(1)) + "%" : "—";
  const unique = (v: string[]) => [...new Set(v)].sort();
  const label = (s: string) => "<b>" + esc(s) + "</b>";
  const section = (title: string, caption: string, body: string) =>
    "<section><h2>" +
    title +
    "</h2><p>" +
    caption +
    "</p>" +
    body +
    "</section>";
  const pp = (x: number) => (100 * x).toFixed(1) + " pp";
  const comparisons = pairs(data);
  const headToHead = parts.length === 2 ? comparisons[0] : undefined;
  const fullyMatched = headToHead && headToHead.matched * 2 === data.length;
  const allTimed =
    headToHead && headToHead.timings.length === headToHead.matched;
  const sameSetup = data.every(
    (r) =>
      r.harness === data[0]!.harness &&
      r.effort === data[0]!.effort &&
      r.profile === data[0]!.profile,
  );
  const name = (i: number) =>
    esc(sameSetup ? parts[i]!.list[0]!.model : parts[i]!.key);
  const precise = (ms: number) =>
    ms < 100 ? ms + " ms" : (ms / 1000).toFixed(2) + " s";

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
      fullyMatched && a != null && b != null
        ? difference(Math.min(a, b), Math.max(a, b))
        : "";
    const bars = values
      .map(
        (v, i) =>
          `<div class="metric-row">${name(i)}<strong>${v === null ? "Unknown" : format(v)}</strong></div>
      <div class="track" aria-hidden="true">${v === null ? "" : `<i class="series${i}" style="width:${(100 * v) / max}%"></i>`}</div>`,
      )
      .join("");
    return `<div><h3>${title}</h3>${bars}<strong>${caption}</strong></div>`;
  }

  const analysis = headToHead
    ? insights(headToHead, [name(0), name(1)], esc, precise)
    : null;
  const plots = headToHead
    ? diagnostics(headToHead, [name(0), name(1)], esc, median)
    : null;
  const views = dashboard(data, esc, median);
  const panel = (id: string, body: string) =>
    `<div id="panel-${id}" data-panel="${id}">${body}</div>`;
  const overview =
    parts.length !== 2
      ? ""
      : section(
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
  const matched = comparisons
    .map((c) => {
      const left = headToHead ? name(0) : esc(c.left);
      const right = headToHead ? name(1) : esc(c.right);
      const split = `<div class="split"><b>${left} · ${c.leftWins} won</b><span>${c.ties} tied</span><b>${right} · ${c.rightWins} won</b></div>
      <div class="track votes" aria-hidden="true"><i class="series0" style="flex:${c.leftWins}"></i><i style="flex:${c.ties}"></i><i class="series1" style="flex:${c.rightWins}"></i></div>`;
      const gaps = c.differences
        .map((s) => {
          const side = s.gap > 0 ? 0 : 1;
          return `<tr><th><button data-task="${esc(s.task)}">${esc(s.task)}</button></th>
      <td>${s.a}/${s.count}</td>
      <td><div class="gap" aria-hidden="true"><i class="series${side}" style="width:${50 * Math.abs(s.gap)}%"></i></div></td>
      <td>${s.b}/${s.count}</td><td>${side === 0 ? left : right} +${pp(Math.abs(s.gap))}</td></tr>`;
        })
        .join("");
      return `<div class="match">${split}
      <p>${c.matched} matched pairs across ${c.tasks} tasks · ${left} minus ${right}: <b>${pp(c.delta)}</b>
      ${c.interval ? " (95% resampled range " + c.interval.map(pp).join(" to ") + ")" : " (no observed variation; uncertainty not estimated)"}</p>
      ${gaps ? `<div class="scroll"><table><thead><tr><th>Tasks with a gap</th><th>${left}</th><th class="axis"><div class="ticks"><span>100 pp</span><span>0</span><span>100 pp</span></div></th><th>${right}</th><th>Higher pass rate</th></tr></thead><tbody>${gaps}</tbody></table></div>` : ""}
      </div>`;
    })
    .join("");

  function categoryTimes(c: NonNullable<typeof headToHead>) {
    if (!c.timings.length) return "";
    const categories = [...Map.groupBy(c.timings, (m) => m.category)]
      .map(([category, group]) => {
        const a = median(group.map((m) => m.leftMs))!;
        const b = median(group.map((m) => m.rightMs))!;
        return { category, a, b, n: group.length };
      })
      .sort(
        (x, y) =>
          Math.abs(y.a - y.b) - Math.abs(x.a - x.b) ||
          x.category.localeCompare(y.category),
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
  const counts = unique(data.map((r) => r.outcome));
  const tasks = unique(data.map((r) => r.task));
  const levels = unique(data.map((r) => r.difficulty).filter(Boolean));
  const agentActivity = data.some((r) => r.turns)
    ? section(
        "Autonomous runs · tool use and recovery",
        "Counts are per started trial. Recovery means a failed public check followed by a passing public check, not necessarily a correct final patch. See Evidence for the sequence.",
        '<div class="scroll"><table><thead><tr><th>Configuration</th><th>Median turns</th><th>Edited</th><th>Ran tests</th><th>Recovered / saw failure</th><th>Hit turn limit</th></tr></thead><tbody>' +
          parts
            .map((p) => {
              const runs = p.list.filter((r) => r.started);
              const attempts = runs.map((r) =>
                r.observed.actions.filter((a) => a.startsWith("test: ")),
              );
              const failed = attempts.filter((a) =>
                a.some((s) => s !== "test: passed"),
              );
              const recovered = failed.filter(
                (a) =>
                  a.lastIndexOf("test: passed") >
                  a.findIndex((s) => s !== "test: passed"),
              );
              const turns = runs.flatMap((r) => r.observed.turns ?? []);
              return `<tr><th>${esc(p.key)}</th><td>${median(turns) ?? "—"}</td><td>${rate(runs.filter((r) => r.changed.length).length, runs.length)}</td><td>${rate(attempts.filter((a) => a.length).length, runs.length)}</td><td>${rate(recovered.length, failed.length)}</td><td>${rate(runs.filter((r) => r.observed.status === "turn-limit").length, runs.length)}</td></tr>`;
            })
            .join("") +
          "</tbody></table></div>",
      )
    : "";
  const calibration = levels.length
    ? section(
        data.some((r) => r.turns)
          ? "Autonomous pilot · checks by difficulty"
          : "Advanced pilot · checks by difficulty",
        "Difficulty labels are provisional. Each task has four behavior checks. A pass also requires correct file scope and, for repairs, strict compilation. Partial credit never overrides a failure.",
        '<div class="scroll"><table><thead><tr><th>Configuration</th><th>Difficulty</th><th>Trials passed / graded</th><th>Behavior checks</th><th>Ungraded</th></tr></thead><tbody>' +
          parts
            .flatMap((p) =>
              levels.map((level) => {
                const selected = p.list.filter((r) => r.difficulty === level);
                if (!selected.length) return "";
                const graded = selected.filter(
                  (r) => r.outcome === "passed" || r.outcome === "failed",
                );
                const scores = graded.flatMap((r) => r.behavior ?? []);
                const passed = scores.reduce((n, s) => n + s.passed, 0),
                  total = scores.reduce((n, s) => n + s.total, 0);
                return `<tr><th>${esc(p.key)}</th><td>${esc(level)}</td><td>${rate(graded.filter((r) => r.outcome === "passed").length, graded.length)}</td><td>${rate(passed, total)}${total ? `<div class="track"><i class="series0" style="width:${(100 * passed) / total}%"></i></div>` : ""}</td><td>${selected.length - graded.length}</td></tr>`;
              }),
            )
            .join("") +
          "</tbody></table></div>",
      )
    : "";
  const summary = parts
    .map(
      (p) => `
    <tr>
      <th>${esc(p.key)}</th>
      <td>${rate(p.passed, p.graded)}</td>
      <td>${p.excluded}</td>
      <td>${rate(p.passed, p.started)}</td>
      <td>${rate(p.completed, p.started)}</td>
      <td>${seconds(p.median)}</td>
      <td>${p.quality?.toFixed(1) ?? "—"} · ${p.rated}/${p.list.length}</td>
    </tr>`,
    )
    .join("");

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
      return `<div class="plot">${label(part.key)}<div class="bar">${segments.join("")}</div></div>`;
    })
    .join("");
  const legend = counts
    .map(
      (outcome) => `<span class="tag ${esc(outcome)}">${esc(outcome)}</span>`,
    )
    .join(" ");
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
    const mark =
      row.outcome === "passed" ? "✓" : row.outcome === "failed" ? "✕" : status;
    return `<span class="${status}" title="Trial ${row.repeat}: ${status}">#${row.repeat} ${mark}</span>`;
  }

  function taskCell(part: (typeof parts)[number], task: string) {
    const items = part.list
      .filter((r) => r.task === task)
      .sort((a, b) => a.repeat - b.repeat);
    if (!items.length) return "<td>—</td>";
    const outcomes = unique(items.map((r) => r.outcome));
    const uniform = outcomes.length === 1;
    const status = uniform ? esc(outcomes[0]) : "mixed";
    const title = uniform
      ? status
      : `${items.filter((r) => r.outcome === "passed").length} / ${items.length} passed`;
    const badges =
      items.length > 1
        ? `<span class="repeats">${items.map(repeatBadge).join("")}</span>`
        : "";
    return `<td><button data-key="${esc(part.key)}" data-task="${esc(task)}" class="${status}">${title}${badges}</button></td>`;
  }

  const taskRows = tasks
    .sort(
      (a, b) => (failures.get(b)?.length ?? 0) - (failures.get(a)?.length ?? 0),
    )
    .map(
      (task) =>
        `<tr><th>${esc(task)}</th>${parts.map((part) => taskCell(part, task)).join("")}</tr>`,
    );
  const heat = `<div class="scroll"><table>
    <thead><tr><th>Task</th>${parts.map((p) => `<th>${esc(p.key)}</th>`).join("")}</tr></thead>
    <tbody>${taskRows.join("")}</tbody>
  </table></div>`;
  const max = Math.max(1, ...data.map((r) => r.observed.ms ?? 0));
  const color = (i: number) =>
    i === 0
      ? "#096e76"
      : i === 1
        ? "#7046ac"
        : `hsl(${(176 + i * 69) % 360} 60% 37%)`;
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
      return `<div class="plot">${label(part.key)}<svg viewBox="0 0 600 30" role="img" aria-label="Completion times, median ${time}">
      <path d="M10 15H590" stroke="#a3b3bc"/>${dots.join("")}${marker}
    </svg>${time}</div>`;
    })
    .join("");

  // Keep the colors aligned with the full list, including configurations missing prices.
  const priced = parts.flatMap((part, index) =>
    part.estimate === null
      ? []
      : [{ ...part, estimate: part.estimate, fill: color(index) }],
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

  const evidence = data
    .map((r) => {
      const o = r.observed;
      const info = JSON.stringify(
        {
          requested: [r.provider, r.model, r.effort],
          profile: r.profile,
          originalGrade: r.grade,
          instructionFiles: r.instructionFiles,
          observed: [o.provider, o.model, o.effort],
          firstTextMs: o.firstMs,
          wallMs: o.ms,
          input: o.input,
          output: o.output,
          cachedInput: o.cache,
          reasoningTokens: o.reasoning,
          estimatedUSD: o.cost,
          history: r.history,
          turnLimit: r.turns,
          assistantTurns: o.turns,
          tools: o.actions,
          changed: r.changed,
          behavior: r.behavior,
          human: r.rating ?? "not rated",
        },
        null,
        2,
      );
      const details = [
        ...r.checks,
        o.detail,
        r.expected,
        r.question,
        o.answer,
        info,
      ]
        .filter(Boolean)
        .join("\n\n");
      return `<tr>
        <td>${esc(r.task)} #${r.repeat}</td>
        <td>${esc(r.key)}</td>
        <td>${esc(r.outcome)}</td>
        <td>${seconds(o.ms)}</td>
        <td><details><summary>${esc(r.verified)} · details</summary><pre>${esc(details)}</pre></details></td>
      </tr>`;
    })
    .join("");
  return (
    '<h2 aria-live="polite">' +
    data.length +
    (data.length === 1 ? " trial · " : " trials · ") +
    data.filter((r) => r.verified === "confirmed").length +
    " confirmed · " +
    data.filter((r) => r.verified === "unconfirmed").length +
    " unconfirmed · " +
    data.filter((r) => r.verified === "mismatch").length +
    " mismatched</h2>" +
    (parts.length > 2
      ? "<p>Choose a head-to-head pair to see detailed comparisons. Use Reasoning to compare effort levels and Instructions to compare guidance within a model.</p>"
      : "") +
    panel(
      "Overview",
      agentActivity +
        calibration +
        (analysis?.decision ?? "") +
        overview +
        (plots?.overview ?? "") +
        section(
          "Results by requested configuration",
          "Graded = pass or fail. Excluded includes pending human review. Quality is the mean of available 0–4 rubric scores; coverage counts rated trials.",
          '<div class="scroll"><table><thead><tr><th>Configuration</th><th>Pass / graded</th><th>Excluded</th><th>Pass / started</th><th>Completed</th><th>Median</th><th>Quality · coverage</th></tr></thead><tbody>' +
            summary +
            "</tbody></table></div>",
        ) +
        section(
          "Trial outcomes",
          "Select a segment to inspect those trials.",
          legend + bars,
        ),
    ) +
    panel("Reasoning", views.reasoning) +
    panel(
      "Instructions",
      biased
        ? "<section>Clear the outcome and verification filters to compare instructions without selecting on the result.</section>"
        : views.instructions,
    ) +
    panel(
      "Correctness",
      section(
        "Matched pass rates",
        "Each task counts once across confirmed, graded pairs. Bars extend toward the higher pass rate. Gaps are in percentage points (pp). Select a task to see its trials. Ties do not prove equivalence.",
        matched
          ? matched + (analysis?.evidence ?? "")
          : "No eligible pairs in this selection.",
      ) +
        (plots?.correctness ?? "") +
        section(
          "Consistency and failures",
          `Tasks with failures: ${failures.size} of ${tasks.length}. Select a failure count to inspect missed checks, or a cell for all selected repetitions. ✓ pass · ✕ fail.`,
          breakdown + heat,
        ),
    ) +
    panel(
      "Performance",
      (analysis?.speed ?? "") +
        (headToHead ? categoryTimes(headToHead) : "") +
        (plots?.performance ?? "") +
        section(
          "Completion time",
          "Dots are completed trials. Vertical lines mark medians. Shared range: 0 to " +
            seconds(max) +
            ".",
          latency,
        ),
    ) +
    panel(
      "Efficiency",
      (analysis?.resources ?? "") +
        (fullyMatched
          ? ""
          : section(
              "Pass rate vs. estimated cost per pass",
              "Pi price-table estimates, not billed charges. Includes unsuccessful attempts and pending reviews. Estimates are provisional until review. " +
                (parts.length - priced.length) +
                (parts.length - priced.length === 1
                  ? " configuration"
                  : " configurations") +
                " omitted for missing cost or no passes.",
              costChart(),
            )) +
        (plots?.efficiency ?? ""),
    ) +
    panel("Simulator", views.simulator) +
    panel(
      "Evidence",
      section(
        "Trial evidence",
        "Sort using the controls above. Expand a row for the task, answer, timings, checks and available usage. Missing values are unknown. Token definitions differ between hosts.",
        '<div class="scroll"><table><thead><tr><th>Task</th><th>Configuration</th><th>Outcome</th><th>Time</th><th>Telemetry</th></tr></thead><tbody>' +
          evidence +
          "</tbody></table></div>",
      ),
    )
  );
}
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
function activate(data: Row[], fields: (typeof filters)[number][]) {
  const form = document.querySelector("form")!;
  const target = document.querySelector("main")!;
  const select = (field: string) =>
    form.querySelector<HTMLSelectElement>('[name="' + field + '"]')!;
  const nav = document.querySelector("nav")!;
  const tabs = [...nav.querySelectorAll("button")];
  let active = "Overview";
  function show(id: string) {
    active = id;
    for (const tab of tabs) {
      const selected = tab.textContent === id;
      tab.tabIndex = selected ? 0 : -1;
      tab.setAttribute("aria-selected", String(selected));
      const panel = document.getElementById("panel-" + tab.textContent);
      if (panel) {
        panel.hidden = !selected;
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", tab.id);
        panel.tabIndex = 0;
      }
    }
  }
  nav.hidden = false;
  for (const [index, tab] of tabs.entries()) {
    tab.onclick = () => {
      show(tab.textContent);
      if (nav.getBoundingClientRect().top <= 1)
        target.querySelector("h2")?.scrollIntoView();
    };
    tab.onkeydown = (e) => {
      const next =
        e.key === "ArrowRight"
          ? index + 1
          : e.key === "ArrowLeft"
            ? index - 1
            : e.key === "Home"
              ? 0
              : e.key === "End"
                ? tabs.length - 1
                : null;
      if (next === null) return;
      e.preventDefault();
      const other = tabs[(next + tabs.length) % tabs.length]!;
      other.focus();
      other.click();
    };
  }
  show(active);
  let filtered = data;
  function update() {
    const pair = form
      .querySelector<HTMLSelectElement>('[name="pair"]')
      ?.value.split("|");
    filtered = data.filter(
      (r) =>
        (!pair?.[0] || pair.includes(r.key)) &&
        fields.every((k) => !select(k).value || select(k).value === r[k]),
    );
    const order = select("sort").value;
    filtered.sort((a, b) =>
      order === "ms"
        ? (a.observed.ms ?? Infinity) - (b.observed.ms ?? Infinity)
        : order === "task"
          ? a.task.localeCompare(b.task)
          : a.key.localeCompare(b.key),
    );
    target.innerHTML = render(
      filtered,
      Boolean(select("outcome").value || select("verified").value),
    );
    show(active);
    if (filtered.length && select("outcome").value) {
      target.querySelector("h2")!.after(
        Object.assign(document.createElement("p"), {
          textContent:
            "Outcome filter active. Rates and costs below exclude other outcomes and do not describe the full run.",
        }),
      );
    }
  }
  form.onchange = update;
  form.onreset = () => setTimeout(update, 0);
  target.oninput = (e) => {
    const slider = e.target;
    if (!(slider instanceof HTMLElement)) return;
    const controls = slider.closest<HTMLElement>("#routing");
    if (controls) {
      if (slider instanceof HTMLInputElement)
        slider.closest("label")!.querySelector("output")!.value = slider.value;
      controls.querySelector("#strategies")!.innerHTML = dashboard(
        filtered,
        esc,
        median,
        controls,
      ).simulator;
      return;
    }
    if (!(slider instanceof HTMLInputElement)) return;
    if (slider.id === "margin") {
      const box = slider.closest<HTMLElement>("#tolerance")!;
      box.querySelector("output")!.value = slider.value + " s";
      box.querySelector("[aria-live]")!.innerHTML = toleranceBars(
        box.dataset.gaps!.split(",").map(Number),
        slider.valueAsNumber * 1000,
      );
      return;
    }
    if (slider.id !== "deadline") return;
    const seconds = slider.valueAsNumber;
    target.querySelector<HTMLOutputElement>(
      'label[for="deadline"] output',
    )!.value = seconds + " s";
    const marker = target.querySelector("#marker")!;
    for (const attr of ["x1", "x2"])
      marker.setAttribute(
        attr,
        String(50 + (300 * seconds) / Number(slider.max)),
      );
    for (const span of target.querySelectorAll<HTMLElement>("[data-times]")) {
      const n = span.dataset
        .times!.split(",")
        .filter((v) => v !== "" && Number(v) <= seconds * 1000).length;
      span.querySelector("strong")!.textContent = n + "/" + span.dataset.total;
    }
  };
  target.onclick = (e) => {
    const button =
      e.target instanceof Element ? e.target.closest("button") : null;
    if (!button) return;
    for (const k of ["key", "task", "outcome", "category", "workload"])
      if (button.dataset[k]) select(k).value = button.dataset[k]!;
    show(
      button.dataset.workload || button.dataset.category
        ? "Overview"
        : "Evidence",
    );
    update();
    if (button.dataset.category || button.dataset.workload) {
      const heading = target.querySelector("h2")!;
      heading.tabIndex = -1;
      heading.focus();
      heading.scrollIntoView();
      return;
    }
    const first = target.querySelector("details");
    if (first) {
      first.open = true;
      first.querySelector("summary")?.focus();
    }
  };
}
const css = readFileSync(new URL("../report.css", import.meta.url), "utf8");

function page(title: string, body: string, js: string) {
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';style-src \'unsafe-inline\';script-src \'unsafe-inline\';base-uri \'none\';form-action \'none\'"><title>' +
    esc(title) +
    "</title><style>" +
    css +
    "</style><body><small>HARNESS EVAL / OFFLINE</small><h1>" +
    esc(title) +
    "</h1>" +
    body +
    "<script>" +
    js +
    "</script></body></html>"
  );
}
export function report(data: Row[], note: string, findings: string[] = []) {
  const fields = filters.filter(
    (k) => k !== "difficulty" || data.some((r) => r.difficulty),
  );
  const options = fields
    .map(
      (k) =>
        "<label>" +
        k +
        '<select name="' +
        k +
        '"><option value="">All</option>' +
        [...new Set(data.map((r) => r[k]))]
          .sort(
            k === "effort"
              ? (a, b) =>
                  ["medium", "high", "xhigh"].indexOf(a) -
                  ["medium", "high", "xhigh"].indexOf(b)
              : undefined,
          )
          .map((v) => "<option>" + esc(v) + "</option>")
          .join("") +
        "</select></label>",
    )
    .join("");
  const comparisons =
    new Set(data.map((r) => r.key)).size > 2 ? pairs(data) : [];
  const choosePair = comparisons.length
    ? `<label>Head-to-head<select name="pair"><option value="">All configurations</option>${comparisons.map((c) => `<option value="${esc(c.left + "|" + c.right)}">${esc(c.left)} vs ${esc(c.right)}</option>`).join("")}</select></label>`
    : "";
  const tabs = [
    "Overview",
    "Reasoning",
    "Instructions",
    "Correctness",
    "Performance",
    "Efficiency",
    "Simulator",
    "Evidence",
  ]
    .map(
      (id) =>
        `<button type="button" id="tab-${id}" role="tab" aria-controls="panel-${id}">${id}</button>`,
    )
    .join("");
  const intro =
    "<p>" +
    esc(note) +
    (data.some((r) => r.history?.repository) || note.startsWith("upstream · ")
      ? "</p><p>Upstream Pi repairs · pinned package sources · independent offline scenarios, not full upstream suites. Evidence includes repository and revisions. Public fixes may have appeared in training data.</p>"
      : data.some((r) => r.history) || note.startsWith("historical · ")
        ? "</p><p>Historical Pi repairs · pinned repository snapshots · offline CLI fixtures. Evidence includes base and fix commits. Public fixes may have appeared in training data.</p>"
        : data.some((r) => r.turns) || note.startsWith("autonomous · ")
          ? "</p><p>Autonomous Pi · scoped repository tools · no shell. Times include tool execution. Usage covers reported assistant turns. Public tests do not establish correctness.</p>"
          : "</p><p>Closed-book responses · executor-applied changes · no agent shell. Host instructions may differ. Only verified settings qualify for matched comparisons.</p>") +
    (findings.length
      ? "<section><h2>Full-run comparison · unaffected by filters</h2>" +
        findings.map((f) => "<p>" + esc(f) + "</p>").join("") +
        "<p>Count one win per task with a higher pass rate across repetitions. A lead requires complete coverage, an adjusted two-sided sign-test p ≤ 0.05 and a higher overall pass rate. This describes this task set, not all coding work.</p></section>"
      : "<p>Descriptive results only. This run does not establish a winner.</p>");
  return page(
    [...new Set(data.map((r) => r.model))].sort().join(" vs. ") ||
      "Coding task comparison",
    intro +
      "<form>" +
      choosePair +
      options +
      '<label>Sort<select name="sort"><option value="key">Configuration</option><option value="ms">Time</option><option value="task">Task</option></select></label><button type="reset">Reset</button></form><nav hidden role="tablist" aria-label="Report views">' +
      tabs +
      "</nav><main>" +
      render(data) +
      "</main>",
    [
      esc,
      median,
      summarize,
      pairs,
      insights,
      dashboard,
      diagnostics,
      toleranceBars,
      render,
      activate,
    ]
      .map((f) => f.toString())
      .join("\n") +
      "\nactivate(" +
      JSON.stringify(data).replaceAll("<", "\\u003c") +
      "," +
      JSON.stringify(fields) +
      ");",
  );
}
function saveReview() {
  const records: Record<string, unknown> = {};
  for (const section of document.querySelectorAll("section")) {
    const [decision, ...scores] = [...section.querySelectorAll("select")].map(
      (s) => s.value,
    );
    records[section.id] = {
      decision,
      scores: scores.map((s) => (s === "" ? null : Number(s))),
      notes: section.querySelector("textarea")!.value,
    };
  }
  const a = document.createElement("a");
  a.download = "ratings.json";
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(records)], { type: "application/json" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function reviewField(name: string, choices: string[], current: string) {
  const options = choices.map((value) => {
    const selected = current === value ? " selected" : "";
    return `<option value="${esc(value)}"${selected}>${esc(value || "N/A")}</option>`;
  });
  return `<label>${esc(name)}<select>${options.join("")}</select></label>`;
}

export function review(data: Row[]) {
  const completed = data.filter((r) => r.observed.status === "completed");
  const body = shuffle(completed)
    .map((row, index) => {
      const rubric = all.find((task) => task.id === row.task)!.rubric;
      const decision = reviewField(
        "Mandatory criteria",
        ["pending", "pass", "fail"],
        row.rating?.decision ?? "pending",
      );
      const scores = criteria.map((name, i) =>
        reviewField(
          name,
          ["", "0", "1", "2", "3", "4"],
          String(row.rating?.scores[i] ?? ""),
        ),
      );
      return `<section id="${esc(row.id)}">
      <h2>Response ${index + 1} · ${esc(row.task)}</h2>
      <pre>${esc(row.question)}</pre>
      <p>${esc(rubric)}</p>
      <pre>${esc(row.observed.answer)}</pre>
      ${decision}${scores.join("")}<textarea aria-label="Notes">${esc(row.rating?.notes ?? "")}</textarea>
    </section>`;
    })
    .join("");
  return page(
    "Blind review",
    "<p>0 missing or wrong · 1 major issues · 2 partial · 3 minor issues · 4 fully meets the task. Equal scores are ties. A human pass cannot override a failed check.</p>" +
      body +
      "<button>Download ratings</button>",
    "document.querySelector('button').onclick=" + saveReview.toString(),
  );
}
export function generate(folder: string, importPath?: string) {
  const read = (file: string) => readFileSync(join(folder, file), "utf8");
  const manifest = z
    .object({
      id: z.uuid(),
      trials: z.array(trial),
      options,
      snapshot: z.object({ revision: z.string() }),
      excluded: z.array(z.string()),
    })
    .parse(JSON.parse(read("manifest.json")));
  const results = read("results.jsonl")
    .split("\n")
    .filter(Boolean)
    .map((l) => result.parse(JSON.parse(l)));
  const suite = manifest.options.suite;
  if (
    Array.isArray(manifest.options.profile) ||
    (suite !== "smoke" && suite !== "probe")
  ) {
    const fixtures =
      suite === "autonomous" &&
      manifest.snapshot.revision === digest(JSON.stringify(autonomousPilot))
        ? autonomousPilot
        : suite === "upstream" &&
            manifest.snapshot.revision === digest(JSON.stringify(upstreamPilot))
          ? upstreamPilot
          : suites[suite];
    if (
      manifest.snapshot.revision !== digest(JSON.stringify(fixtures)) ||
      manifest.trials.some((t) => !fixtures.some((f) => f.id === t.task))
    )
      throw Error(
        suite[0]!.toUpperCase() +
          suite.slice(1) +
          " suite revision changed. Rebuild with the original fixtures.",
      );
    const planned = new Map(manifest.trials.map((t) => [t.id, t]));
    for (const r of results) {
      const t = planned.get(r.id);
      if (!t || JSON.stringify(t) !== JSON.stringify(trial.strip().parse(r)))
        throw Error("Duplicate or unplanned trial");
      planned.delete(r.id);
    }
  }
  const reviews = ratings.parse(
    JSON.parse(
      importPath ? readFileSync(importPath, "utf8") : read("ratings.json"),
    ),
  );
  if (Object.keys(reviews).some((id) => !results.some((r) => r.id === id)))
    throw Error("Ratings do not belong to this run");
  if (importPath)
    writeFileSync(
      join(folder, "ratings.json"),
      JSON.stringify(reviews, null, 2),
    );
  const data = rows(results, reviews);
  const note =
    manifest.options.suite +
    " · " +
    manifest.id +
    " · " +
    results.length +
    " of " +
    manifest.trials.length +
    " recorded · unstarted: " +
    (manifest.trials.length - results.length) +
    " · excluded settings: " +
    (manifest.excluded.join("; ") || "none") +
    (existsSync(join(folder, "run-note.txt"))
      ? " · " + read("run-note.txt")
      : "");
  const findings = conclusions(data, manifest.options);
  for (const line of findings) console.log(line);
  writeFileSync(join(folder, "report.html"), report(data, note, findings));
  writeFileSync(join(folder, "review.html"), review(data));
  console.table(
    summarize(data).map(({ key, passed, graded, completed, median }) => ({
      key,
      passed,
      graded,
      completed,
      median,
    })),
  );
  console.log(join(folder, "report.html"));
}
