import type { pairs } from "./statistics.js";
import { esc, precise as time } from "./report-format.js";

// Embedded in the offline report. Use the same matched rows as the sign test.
export function insights(pair: ReturnType<typeof pairs>[number], names: [string, string]) {
  const { samples, timings, matched, interval, delta } = pair;
  const sides = ["left", "right"] as const;
  const colors = ["#096e76", "#7046ac"];
  const money = (v: number) => "$" + Number(v.toPrecision(4));
  const percent = (v: number) => Number((v * 100).toFixed(1)) + "%";
  const total = (values: (number | null)[]) =>
    values.every((v) => v !== null) ? values.reduce((a, b) => a + b, 0) : null;
  function stats(group: typeof samples, side: (typeof sides)[number]) {
    const rows = group.map((s) => s[side]);
    return {
      cost: total(rows.map((r) => r.observed.cost)),
      passes: rows.filter((r) => r.outcome === "passed").length,
      input: total(rows.map((r) => r.observed.input)),
      output: total(rows.map((r) => r.observed.output)),
    };
  }
  function costComparison(left: number | null, right: number | null) {
    if (left === null || right === null) return "Total cost unknown.";
    if (left === right) return "Equal estimated cost.";
    const cheaper = names[left < right ? 0 : 1];
    return `For lower cost: ${cheaper} (estimated savings: ${money(Math.abs(left - right))}).`;
  }

  const workloads = Map.groupBy(samples, (s) => s.left.workload);
  const cards = [...workloads]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([workload, group]) => {
      const n = group.length;
      const a = stats(group, "left"),
        b = stats(group, "right");
      const extra = Math.abs(a.passes - b.passes);
      const lead = !extra
        ? `Both passed ${a.passes}/${n}`
        : `${names[a.passes > b.passes ? 0 : 1]} passed ${extra} more`;
      const cost = costComparison(a.cost, b.cost);
      const timed = timings.filter((s) => s.left.workload === workload);
      const faster = timed.filter((s) => s.leftMs < s.rightMs).length;
      const slower = timed.filter((s) => s.leftMs > s.rightMs).length;
      return `<article><small>${esc(workload)}</small><h3>${lead}</h3>
      <p>${names[0]} ${a.passes}/${n} · ${names[1]} ${b.passes}/${n}.<br>${cost}</p>
      ${
        timed.length
          ? `<div class="track votes" aria-hidden="true"><i class="series0" style="flex:${faster}"></i><i style="flex:${timed.length - faster - slower}"></i><i class="series1" style="flex:${slower}"></i></div>
      <div>Shorter times (${timed.length} pairs): ${names[0]} ${faster} · ${names[1]} ${slower} · ${timed.length - faster - slower} equal.</div>`
          : "No paired timings."
      }
      ${workloads.size > 1 ? `<button data-workload="${esc(workload)}">Explore ${esc(workload)}</button>` : ""}</article>`;
    })
    .join("");
  const decision = `<section><h2>Which configuration fits the work?</h2><p>${matched} confirmed, graded pairs in this selection. These are observations, not predictions. Each bar counts shorter completion times, including incorrect answers.</p><div class="panels">${cards}</div></section>`;

  const votes = pair.leftWins + pair.rightWins;
  const pp = (n: number) => Number((100 * n).toFixed(1)) + " pp";
  const evidence =
    `<h3>How much evidence separates them?</h3>
    <p>Tasks with different pass rates: ${votes} of ${pair.tasks}. Only these tasks would count in a sign test. Repeating a task does not add independent votes.</p>` +
    (interval
      ? (() => {
          const lo = interval[0]!,
            hi = interval[1]!;
          const bound = Math.max(Math.abs(lo), Math.abs(hi), Math.abs(delta));
          const position = (v: number) => 50 + (50 * v) / bound;
          return `<div class="ticks"><span>${names[1]} ahead</span><span>${names[0]} ahead</span></div>
      <div class="uncertainty" aria-hidden="true"><i style="left:${position(lo)}%;width:${position(hi) - position(lo)}%"></i><b style="left:${position(delta)}%"></b></div>
      <div class="ticks"><span>−${pp(bound)}</span><span>0</span><span>+${pp(bound)}</span></div>
      <p>Dot: ${names[0]} minus ${names[1]} (${pp(delta)}). The 95% task bootstrap range (${pp(lo)} to ${pp(hi)}) ${lo <= 0 && hi >= 0 ? "includes a tie" : "excludes zero"}. This descriptive range does not replace the full-run test.</p>`;
        })()
      : "<p>No variation among task gaps to estimate a range. This does not prove equivalence.</p>");

  function speedCharts() {
    const n = timings.length;
    if (!n) return "<p>No matched completion times.</p>";
    const max = Math.max(...timings.flatMap((t) => [t.leftMs, t.rightMs]));
    const scale = Math.max(5, Math.ceil(max / 5000) * 5);
    const size = 300;
    const x = (ms: number) => 50 + (size * ms) / (scale * 1000);
    const y = (ms: number) => 370 - x(ms);
    const ticks = Array.from({ length: 6 }, (_, i) => i / 5);
    const axes = (rate: boolean) =>
      ticks
        .map(
          (v) => `<path d="M${50 + size * v} 20v300M50 ${320 - size * v}h300" stroke="#d5e1e5"/>
      <text x="${50 + size * v}" y="340" text-anchor="middle">${Math.round(v * scale)}s</text>
      <text x="44" y="${324 - size * v}" text-anchor="end">${rate ? percent(v) : Math.round(v * scale) + "s"}</text>`,
        )
        .join("");
    const dots = timings
      .map(
        (t) =>
          `<circle cx="${x(t.leftMs)}" cy="${y(t.rightMs)}" r="4" opacity=".75" fill="${t.leftMs === t.rightMs ? "#536172" : colors[t.leftMs < t.rightMs ? 0 : 1]}"><title>${esc(t.task)} #${t.repeat}: ${names[0]} ${time(t.leftMs)}, ${names[1]} ${time(t.rightMs)}</title></circle>`,
      )
      .join("");
    const faster = timings.filter((t) => t.leftMs < t.rightMs).length;
    const slower = timings.filter((t) => t.leftMs > t.rightMs).length;
    const scatter = `<article><h3>Which was faster?</h3><p>${names[0]} was faster in ${faster}/${n} pairs and ${names[1]} in ${slower}/${n}. The diagonal marks equal times.</p>
      <svg viewBox="0 0 380 370" role="img" aria-label="Paired completion times. Horizontal: ${names[0]}. Vertical: ${names[1]}.">
      <text x="50" y="13">↑ ${names[1]} time</text>${axes(false)}<path d="M50 320L350 20" stroke="#365264" stroke-dasharray="5 4"/>
      <text x="58" y="42" fill="${colors[0]}">${names[0]} faster</text><text x="344" y="307" text-anchor="end" fill="${colors[1]}">${names[1]} faster</text>
      ${dots}<text x="350" y="360" text-anchor="end">${names[0]} time →</text></svg></article>`;
    const deadline = Math.min(15, scale);
    const series = sides.map((side) =>
      timings
        .filter((t) => t[side].outcome === "passed")
        .map((t) => (side === "left" ? t.leftMs : t.rightMs))
        .sort((a, b) => a - b),
    );
    const curves = series
      .map(
        (times, i) =>
          `<path d="M50 320${times.map((ms, j) => `H${x(ms)}V${320 - (size * (j + 1)) / n}`).join("")}H350" fill="none" stroke="${colors[i]}" stroke-width="2.5" ${i ? 'stroke-dasharray="5 3"' : ""}/>`,
      )
      .join("");
    const counts = series
      .map(
        (times, i) =>
          `<span data-total="${n}" data-times="${times.join(",")}">${names[i]} (${i ? "dashed" : "solid"}) <strong>${times.filter((ms) => ms <= deadline * 1000).length}/${n}</strong></span>`,
      )
      .join(" · ");
    const curve = `<article><h3>How many were correct in time?</h3><p>At each deadline, count only passes that finished by then. Failures stay in the denominator.</p>
      <svg viewBox="0 0 380 370" role="img" aria-label="Share correct by elapsed time"><text x="50" y="13">↑ Passed by deadline</text>${axes(true)}${curves}
      <line id="marker" x1="${x(deadline * 1000)}" x2="${x(deadline * 1000)}" y1="20" y2="320" stroke="#173046" stroke-dasharray="2 3"/><text x="350" y="360" text-anchor="end">Deadline →</text></svg>
      <label for="deadline">Deadline: <output>${deadline} s</output></label><input id="deadline" type="range" min="0" max="${scale}" value="${deadline}" step="1">
      <div aria-live="polite">${counts}</div></article>`;
    const tails = sides
      .map((side, i) => {
        const times = timings
          .map((t) => (side === "left" ? t.leftMs : t.rightMs))
          .sort((a, b) => a - b);
        const p95 = times[Math.ceil(n * 0.95) - 1]!;
        return `<div><b>${names[i]}</b> · P95 ${time(p95)} · longest ${time(times[n - 1]!)}<div class="track"><i class="series${i}" style="width:${(100 * p95) / (scale * 1000)}%"></i></div></div>`;
      })
      .join("");
    return `<p>${n} of ${matched} matched pairs have both times. Each dot is one task and repetition. Hover for details. Times include CLI and network delays.</p><div class="panels">${scatter}${curve}</div><h3>How long did slower calls take?</h3><p>At least 95% finished within the P95 time. With fewer than 20 pairs this is the maximum.</p>${tails}`;
  }
  const speed = `<section><h2>Speed and deadlines</h2>${speedCharts()}</section>`;

  const a = stats(samples, "left"),
    b = stats(samples, "right");
  const totals = [a, b];
  function costTradeoff(gap: number, extra: number, cheaper: number, more: number) {
    if (!gap) return "Both have the same estimated total cost.";
    if (!extra) return `${names[cheaper]} cost ${money(gap)} less for the same number of passes.`;
    if (cheaper === more) return `${names[cheaper]} had more passes and cost ${money(gap)} less.`;
    return `${names[more]} cost ${money(gap)} more for ${extra} additional ${extra === 1 ? "pass" : "passes"} (${money(gap / extra)} per extra pass).`;
  }

  function costFrontier() {
    if (a.cost === null || b.cost === null)
      return {
        tradeoff:
          "A cost comparison requires prices for both configurations on every matched trial.",
        frontier: "",
      };
    const gap = Math.abs(a.cost - b.cost),
      extra = Math.abs(a.passes - b.passes);
    const cheaper = a.cost < b.cost ? 0 : 1;
    const more = a.passes > b.passes ? 0 : 1;
    const both = extra > 0 && gap > 0 && cheaper !== more;
    const tradeoff = costTradeoff(gap, extra, cheaper, more);
    const max = Math.max(a.cost, b.cost) || 1;
    const points = totals.map((t, i) => ({
      x: 55 + (420 * t.cost!) / max,
      y: 145 - (120 * t.passes) / matched,
      efficient: both || (!extra && !gap) || i === (gap ? cheaper : more),
    }));
    const frontier = `<div class="panels"><svg viewBox="0 0 520 185" role="img" aria-label="Observed cost and correctness frontier">
    <path d="M55 25V145H475" stroke="#455c6e" fill="none"/>
    <text x="5" y="28">100%</text><text x="22" y="145">0%</text><text x="55" y="171">$0</text><text x="265" y="171" text-anchor="middle">Estimated total cost</text><text x="475" y="171" text-anchor="end">${money(max)}</text>
    ${points.map(({ x, y, efficient }, i) => `<circle cx="${x}" cy="${y}" r="${i ? 5 : 8}" fill="${colors[i]}"/>${efficient ? `<circle cx="${x}" cy="${y}" r="12" fill="none" stroke="#173046" stroke-width="1.5"/>` : ""}`).join("")}</svg>
    <div>${totals.map((t, i) => `<p><b style="color:${colors[i]}">${names[i]}</b> · ${percent(t.passes / matched)} passed · ${money(t.cost!)} total${t.passes ? " · " + money(t.cost! / t.passes) + " per pass" : ""}${points[i]!.efficient ? " · on frontier" : ""}</p>`).join("")}
    <p>Higher means more passes. Left costs less. A ring marks a choice on the frontier: you cannot improve one measure without giving up something on the other.</p></div></div>`;
    return { tradeoff, frontier };
  }
  const { tradeoff, frontier } = costFrontier();
  const tokens = (["input", "output"] as const)
    .map((key) => {
      const values = totals.map((t) => (t.passes && t[key] !== null ? t[key] / t.passes : null));
      const max = Math.max(1, ...values.map((v) => v ?? 0));
      return `<article><h3>${key === "input" ? "Input" : "Output"} tokens per pass</h3>${values.map((v, i) => `<div class="metric-row">${names[i]}<strong>${v === null ? "Unknown" : Math.round(v).toLocaleString("en-US")}</strong></div>${v === null ? "" : `<div class="track"><i class="series${i}" style="width:${(100 * v) / max}%"></i></div>`}`).join("")}</article>`;
    })
    .join("");
  const resources = `<section><h2>Cost and token efficiency</h2><p><b>${tradeoff}</b> Pi price estimates, not bills. Based on ${matched} matched pairs only.</p>${frontier}<div class="panels">${tokens}</div><p>Reported tokens across ${matched} matched pairs divided by passes, including work on failed answers. Token counts do not measure compute or explain pricing. Missing counts or no passes give no estimate.</p></section>`;
  return { decision, evidence, speed, resources };
}
