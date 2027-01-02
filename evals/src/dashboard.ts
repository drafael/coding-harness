import type { Row } from "./analysis.js";
import {
  compareEfforts,
  compareInstructions,
  levels,
  graded,
  matchStrategies,
  scoreRoutes,
} from "./comparisons.js";
import { esc } from "./report-format.js";
import { taskSlot } from "./statistics.js";

type InstructionChange = NonNullable<ReturnType<typeof compareInstructions>>;

const money = (v: number) => "$" + Number(v.toPrecision(4));
const seconds = (v: number) => Number((v / 1000).toFixed(3)) + " s";
const percent = (v: number) => Number((100 * v).toFixed(1)) + "%";

export function reasoningPanel(data: Row[]) {
  const intro = `<h2>What changes with reasoning effort?</h2><p>Compare levels within a model, harness, provider and profile. Each block matches confirmed, graded trials by task and repetition across its measured levels. Scales are shared by column. Effort is a setting, not a token count. Unknown means telemetry is incomplete.</p>`;
  const cohorts = compareEfforts(data);
  const all = cohorts.flatMap((c) => c.values);
  type Cohort = (typeof cohorts)[number];
  const fields = [
    ["rate", "Pass rate", percent],
    ["latency", "Median time", seconds],
    ["cost", "Estimated total", money],
    ["tokens", "Median reasoning tokens", (v: number) => String(v)],
  ] as const;

  type Field = (typeof fields)[number];
  function missingMetric(group: Row[], level: (typeof levels)[number], matched: boolean) {
    if (matched) return "Unknown";
    return group.some((row) => row.effort === level) ? "No match" : "Not in selection";
  }

  function metricChart(cohort: Cohort, index: number, metric: Field) {
    const [field, title, format] = metric;
    const { present, values } = cohort;
    const max = field === "rate" ? 1 : Math.max(...all.flatMap((v) => v[field] ?? [])) || 1;
    const rows = levels.map((level) => {
      const metrics = values[present.indexOf(level)];
      const amount = metrics?.[field];
      const label =
        amount == null
          ? missingMetric(cohort.group, level, Boolean(metrics))
          : format(amount) + (field === "rate" ? ` · ${metrics!.passes}/${cohort.n}` : "");
      const track =
        amount == null
          ? '<div class="track missing"></div>'
          : `<div class="track"><i class="series${index % 2}" style="width:${(100 * amount) / max}%"></i></div>`;
      return `<div class="metric-row"><span>${level}</span><strong>${label}</strong></div>${track}`;
    });
    return `<article><h3>${title}</h3>${rows.join("")}</article>`;
  }

  function delta(before: number | null, after: number | null, format: (v: number) => string) {
    if (before === null || after === null) return "unknown";
    const sign = after > before ? "+" : after < before ? "−" : "";
    return sign + format(Math.abs(after - before));
  }

  function effortChanges({ changes, present }: Cohort) {
    return changes
      .map(({ a, b, rescued, regressed, extraCost }, i) => {
        const price = extraCost === null ? "" : ` · ${money(extraCost)} per additional pass`;
        return `<p><b>${present[i]} → ${present[i + 1]}</b> · ${rescued} fail → pass, ${regressed} pass → fail · ${delta(a.rate, b.rate, (v) => Number((100 * v).toFixed(1)) + " pp")} · median time ${delta(a.latency, b.latency, seconds)} · cost ${delta(a.cost, b.cost, money)}${price}</p>`;
      })
      .join("");
  }

  const blocks = cohorts
    .map((cohort, index) => {
      const { key, group, present, n } = cohort;
      const charts = fields.map((field) => metricChart(cohort, index, field)).join("");
      const changes = effortChanges(cohort);
      const status = !n
        ? "No common confirmed, graded repetitions."
        : present.length === 1
          ? `Only ${present[0]} is measured here. No effort comparison is possible.`
          : `${n} shared repetitions per level. Changes below are descriptive, not a significance test.`;
      return `<h3>${esc(key)}</h3><p>${status} ${n * present.length} of ${group.length} selected records used.</p><div class="effort-grid">${charts}</div>${changes}`;
    })
    .join("");
  return `<section>${intro}${blocks}</section>`;
}

export function instructionsPanel(data: Row[]) {
  const files = new Map(data.map((r) => [r.harness + " · " + r.profile, r.instructionFiles]));
  const legend = [...files]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([p, names]) =>
        `<li><b>${esc(p)}</b> · ${esc(names.join(" + ") || "no extra instructions")}</li>`,
    )
    .join("");
  const intro = `<section><h2>Do instructions improve the result?</h2><p>Profiles add file text to the prompt. This tests supplied guidance, not automatic skill discovery or whether the agent followed every instruction.</p><ul>${legend}</ul>`;
  function passChanges({
    count,
    passes,
    rescued,
    lost,
    delta,
    ties,
  }: InstructionChange["changes"]) {
    if (!count) return "<p>No matched automated grades.</p>";
    const verdict =
      delta === 0 ? "Same pass rate" : delta > 0 ? "Higher pass rate" : "Lower pass rate";
    return `<strong>${verdict}: ${passes}/${count} → ${passes + delta}/${count} passed · ${delta > 0 ? "+" : ""}${((100 * delta) / count).toFixed(1)} pp</strong>
          <div class="track votes" aria-hidden="true"><i style="background:#096e76;width:${(100 * rescued) / count}%"></i><i style="background:#d5e1e5;width:${(100 * ties) / count}%"></i><i style="background:#ad3044;width:${(100 * lost) / count}%"></i></div>
          <div class="split"><b>${rescued} improved</b><span>${ties} unchanged</span><b>${lost} regressed</b></div>`;
  }

  function behaviorChecks({ before, after, total, pairs }: InstructionChange["behavior"]) {
    if (!total) return "";
    return `<p>Behavior checks: ${before}/${total} → ${after}/${total} · ${pairs} pairs</p>`;
  }

  function ratings({ ratings, completed }: InstructionChange) {
    const scoreRows = ratings
      .map(({ criterion, mean, rated }) => {
        return `<div class="metric-row"><span>${esc(criterion)}</span><strong>${mean > 0 ? "+" : ""}${mean.toFixed(2)} · ${rated}/${completed} rated pairs</strong></div>`;
      })
      .join("");
    return scoreRows
      ? `<h3>Blind ratings · mean change out of 4</h3>${scoreRows}`
      : "<p>No paired human ratings. Use review.html to rate both responses.</p>";
  }

  function card(a: Row[], b: Row[]) {
    const { profile: before, instructionFiles: base } = a[0]!;
    const { profile: after, instructionFiles: added } = b[0]!;
    const change = added.filter((f) => !base.includes(f)).map((f) => f.split("/")[1] ?? f);
    const title = `<h3>${esc(before)} → ${esc(after)}</h3><p>Add ${esc(change.join(" + "))}</p>`;
    const result = compareInstructions(a, b);
    if (!result)
      return `<article>${title}Duplicate task/repetition. Comparison withheld.</article>`;
    const { beforeCompleted, afterCompleted, n, completed, changes, stats, behavior } = result;
    const values = (key: "cost" | "latency", fmt: (n: number) => string) =>
      stats.map((m) => (m[key] === null ? "unknown" : fmt(m[key]))).join(" → ");
    return (
      `<article>${title}<p>Confirmed completions: ${beforeCompleted}/${n} → ${afterCompleted}/${n}<br>${completed}/${n} completed pairs · ${changes.count}/${n} automatically graded pairs</p>` +
      passChanges(changes) +
      behaviorChecks(behavior) +
      (completed
        ? `<p>Median time: ${values("latency", seconds)}<br>Estimated total: ${values("cost", money)}</p>`
        : "") +
      ratings(result) +
      `</article>`
    );
  }

  function taskStatus(row: Row) {
    if (row.observed.status !== "completed") return row.observed.status;
    if (row.verified !== "confirmed") return row.verified;
    return row.grade;
  }

  function taskCell(records: Row[], profile: string) {
    const found = records.filter((row) => row.profile === profile);
    if (found.length !== 1) return `<td>${found.length ? "Duplicate" : "Missing"}</td>`;
    const row = found[0]!;
    const label = taskStatus(row);
    const checks = row.behavior ? ` · ${row.behavior.passed}/${row.behavior.total}` : "";
    return `<td><button class="${graded(row) ? row.grade : ""}" data-key="${esc(row.key)}" data-task="${esc(row.task)}">${esc(label)}${checks}</button></td>`;
  }

  function taskRows(group: Row[], profiles: string[]) {
    const slots = [...Map.groupBy(group, taskSlot).values()].sort(
      (a, b) => a[0]!.task.localeCompare(b[0]!.task) || a[0]!.repeat - b[0]!.repeat,
    );
    return slots
      .map((records) => {
        const { task, repeat } = records[0]!;
        const cells = profiles.map((profile) => taskCell(records, profile)).join("");
        return `<tr><th><button data-task="${esc(task)}">${esc(task)} #${repeat}</button></th>${cells}</tr>`;
      })
      .join("");
  }

  function comparisons(arms: Row[][]) {
    const contrasts: string[] = [];
    // Compare strict subsets only. Replacing one skill with another is not an addition.
    for (const [i, a] of arms.entries()) {
      const base = a[0]!.instructionFiles;
      for (const b of arms.slice(i + 1)) {
        const added = b[0]!.instructionFiles;
        if (added.length > base.length && base.every((file) => added.includes(file)))
          contrasts.push(card(a, b));
      }
    }
    return contrasts;
  }

  const blocks: string[] = [];
  const cohorts = Map.groupBy(data, (r) =>
    [r.model, r.effort, r.harness, r.provider, r.turns ? `${r.turns} turns` : "closed book"].join(
      " · ",
    ),
  );
  for (const [key, group] of [...cohorts].sort(([a], [b]) => a.localeCompare(b))) {
    const arms = [...Map.groupBy(group, (r) => r.profile)].sort(
      ([nameA, a], [nameB, b]) =>
        a[0]!.instructionFiles.length - b[0]!.instructionFiles.length || nameA.localeCompare(nameB),
    );
    const contrasts = comparisons(arms.map(([, rows]) => rows));
    if (!contrasts.length) continue;
    const cells = taskRows(
      group,
      arms.map(([profile]) => profile),
    );
    blocks.push(
      `<section><h2>${esc(key)}</h2><div class="panels">${contrasts.join("")}</div><h3>Which tasks changed?</h3><p>Select a task or profile cell to inspect its evidence across repetitions.</p><div class="scroll"><table><thead><tr><th>Task</th>${arms.map(([p]) => `<th>${esc(p)}</th>`).join("")}</tr></thead><tbody>${cells}</tbody></table></div></section>`,
    );
  }
  return (
    intro +
    (blocks.length
      ? `<p>Each card compares the same tasks and repetitions with extra instructions. Coverage counts slots recorded on either side. Green: fail → pass. Red: pass → fail. Gray: unchanged, including two failures. Pass rates use original automated grades, not review overrides.</p><p>Time and estimated cost use paired confirmed completions. Ratings compare only criteria scored on both responses. Each card can cover different tasks. Differences do not prove cause.</p>`
      : `<p>No instruction comparison in this selection. Select profiles with and without the same guidance at one model and effort, or plan a matched run. A single profile cannot show an effect.</p>`) +
    "</section>" +
    blocks.join("")
  );
}

export function simulatorPanel(data: Row[], controls?: HTMLElement) {
  const title =
    "<h2>Route by category</h2><p>Replay measured answers, not new requests. Change a category’s configuration to see what would have happened on these same trials. A policy chosen after seeing the answers needs a separate evaluation.</p>";
  const match = matchStrategies(data);
  const unavailable = (note: string) => `<section>${title}<p>${note}</p></section>`;
  if (!match)
    return unavailable(
      "Select one harness, provider and profile with at least two configurations. Leave the model or effort filter open.",
    );
  const { keys, groups } = match;
  if (!groups.length)
    return unavailable("No shared confirmed, graded repetitions across these configurations.");
  const baseline = groups[0]!;
  const categories = [...new Set(baseline.map((row) => row.category))].sort();
  const selectors = controls?.querySelectorAll("select");
  const routes = new Map(
    categories.map((category, index) => {
      const choice = Number(selectors?.[index]?.value ?? 0);
      return [category, groups[choice]!] as const;
    }),
  );
  const priorities = ["Correctness", "Speed", "Savings"];
  const sliders = controls?.querySelectorAll("input");
  const weights = [60, 20, 20].map((initial, index) => Number(sliders?.[index]?.value ?? initial));
  const strategies = scoreRoutes(groups, routes, weights);
  const rows = strategies.map(strategyRow).join("");
  const results = `<div class="scroll"><table>
      <thead><tr>
        <th>Strategy</th><th>Passes</th><th>Median time</th>
        <th>Estimated cost</th><th>Preference score / 100</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
  if (controls) return results;

  const options = keys
    .map((key, index) => `<option value="${index}">${esc(key)}</option>`)
    .join("");
  const choices = categories.map(
    (category) => `<label>${esc(category)}<select>${options}</select></label>`,
  );
  const inputs = priorities.map(
    (name, index) =>
      `<label for="weight-${index}">${name} weight <output>${weights[index]}</output>
        <input id="weight-${index}" type="range" value="${weights[index]}" min="0" max="100">
      </label>`,
  );
  const used = baseline.length * keys.length;
  return `<section id="routing">
      ${title}
      <p>${baseline.length} matched trials per strategy · ${used}/${data.length} selected records used.
      Initially all categories use the first configuration.</p>
      <div class="route-grid">${choices.join("")}</div>
      <h3>How do your priorities change the ranking?</h3>
      <div class="metrics">${inputs.join("")}</div>
      <div id="strategies" aria-live="polite">${results}</div>
      <p>Scores average pass rate, fastest median divided by median time, and lowest estimated cost
      divided by cost, weighted by your sliders. A zero minimum scores 1 for zero and 0 otherwise.
      Set a weight to zero to ignore a missing measure. Scores reflect your preferences, not
      statistical evidence.</p>
    </section>`;

  function strategyRow(strategy: (typeof strategies)[number], index: number) {
    const { passes, rate, latency, cost, score } = strategy;
    const bar =
      score === null
        ? "Unavailable"
        : `${score.toFixed(1)}<div class="track"><i class="series0" style="width:${score}%"></i></div>`;
    return `<tr>
        <th>${index === keys.length ? "Your route" : esc(keys[index])}</th>
        <td>${passes}/${baseline.length} · ${percent(rate)}</td>
        <td>${latency === null ? "Unknown" : seconds(latency)}</td>
        <td>${cost === null ? "Unknown" : money(cost)}</td>
        <td>${bar}</td>
      </tr>`;
  }
}
