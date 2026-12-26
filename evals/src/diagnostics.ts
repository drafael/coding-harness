import type { Row } from "./analysis.js";
import { median, type pairs } from "./statistics.js";
import { esc } from "./report-format.js";

// Each plot below uses the same selected, confirmed pairs as the correctness comparison.
export function diagnostics(pair: ReturnType<typeof pairs>[number], names: [string, string]) {
  const { samples, timings } = pair;
  const sides = ["left", "right"] as const;
  const colors = ["#096e76", "#7046ac"];
  const sec = (ms: number) => Number((ms / 1000).toFixed(2)) + " s";
  const usd = (v: number) => "$" + Number(v.toPrecision(4));
  const signed = (n: number, format: (v: number) => string) =>
    (n < 0 ? "−" : n > 0 ? "+" : "") + format(Math.abs(n));
  const keys = names
    .map((name, i) => `<b style="color:${colors[i]}">${i === 0 ? "●" : "◆"} ${name}</b>`)
    .join(" · ");
  const agreement = samples.filter((m) => m.leftPass === m.rightPass).length;
  const grid = [1, 0]
    .map(
      (a) =>
        `<tr><th>${a ? "Pass" : "Fail"}</th>${[1, 0]
          .map((b) => {
            const n = samples.filter((m) => m.leftPass === a && m.rightPass === b).length;
            return `<td style="background:rgba(9,110,118,${(0.35 * n) / samples.length})">${n} · ${Number(((100 * n) / samples.length).toFixed(1))}%</td>`;
          })
          .join("")}</tr>`,
    )
    .join("");
  const repeats = Map.groupBy(samples, (m) => m.task);
  const k = new Set(samples.map((m) => m.repeat)).size;
  const complete = [...repeats.values()].filter(
    (g) => g.length === k && new Set(g.map((m) => m.repeat)).size === k,
  );
  const reliability =
    k > 1 && complete.length
      ? `<h3>How much did retries change the picture?</h3><p>${complete.length}/${repeats.size} tasks have all ${k} matched repetitions in this selection. Pass@${k} counts at least one pass. Pass^${k} requires every attempt to pass. These are observed outcomes, not a retry policy.</p>${sides
          .map((side, i) => {
            const any = complete.filter((g) => g.some((m) => m[side].outcome === "passed")).length;
            const every = complete.filter((g) =>
              g.every((m) => m[side].outcome === "passed"),
            ).length;
            return `<b>${names[i]}</b><div>At least once: ${any}/${complete.length} · Every time: ${every}/${complete.length} · Mixed: ${any - every}</div><div class="track votes"><i class="series${i}" style="width:${(100 * every) / complete.length}%"></i><i class="series${i}" style="opacity:.38;width:${(100 * (any - every)) / complete.length}%"></i></div>`;
          })
          .join("")}<p>Solid = passed every time. Light = mixed. Gray = never passed.</p>`
      : "";
  const correctness = `<section><h2>Did they pass the same trials?</h2><p>The two configurations agreed on ${agreement}/${samples.length} outcomes. Rows: ${names[0]}. Columns: ${names[1]}. Each repetition counts here.</p><table><thead><tr><th>Outcome</th><th>Pass</th><th>Fail</th></tr></thead><tbody>${grid}</tbody></table>${reliability}</section>`;
  const categoryRows = [...Map.groupBy(samples, (m) => m.category)]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, g]) => {
      const diff = (f: (row: Row) => number | null, mode: "median" | "mean" | "total") => {
        const values = sides.map((side) => g.map((m) => f(m[side])));
        if (values.some((list) => list.includes(null))) return null;
        const [a, b] = values.map((list) => {
          const nums = list.filter((v) => v !== null);
          return mode === "median"
            ? median(nums)!
            : nums.reduce((a, b) => a + b, 0) / (mode === "mean" ? nums.length : 1);
        });
        return a! - b!;
      };
      const cell = (value: number | null, fmt: (v: number) => string, higher = false) => {
        if (value === null) return "<td>Unknown</td>";
        const side = value > 0 === higher ? 0 : 1;
        return value === 0
          ? "<td>Equal</td>"
          : `<td class="favor${side}">${side === 0 ? "●" : "◆"} ${signed(value, fmt)}</td>`;
      };
      return `<tr><th>${esc(category)}</th><td>${g.length}</td>${cell(
        diff((r) => Number(r.outcome === "passed"), "mean"),
        (v) => Number((100 * v).toFixed(1)) + " pp",
        true,
      )}${cell(
        diff((r) => r.observed.ms, "median"),
        sec,
      )}${cell(
        diff((r) => r.observed.cost, "total"),
        usd,
      )}${cell(
        diff((r) => r.observed.output, "mean"),
        (v) => String(Number(v.toFixed(1))),
      )}</tr>`;
    })
    .join("");
  const overview = `<section><h2>Where does each configuration lead?</h2><p>${keys}. Values are the first minus the second. Symbols mark higher pass rate or lower time, estimated cost and token use. Fewer tokens do not imply better answers.</p><div class="scroll"><table><thead><tr><th>Category</th><th>Pairs</th><th>Pass rate</th><th>Median time</th><th>Total cost</th><th>Mean output tokens</th></tr></thead><tbody>${categoryRows}</tbody></table></div></section>`;

  // A common axis for both series. Preserve original run order even after sorting evidence.
  const entries = samples.flatMap((m) => [m.left, m.right]).sort((a, b) => a.sequence - b.sequence);
  const first = entries[0]!.sequence,
    last = entries.at(-1)!.sequence;
  const ordered = sides.map((side) =>
    samples.map((m) => m[side]).sort((a, b) => a.sequence - b.sequence),
  );
  function chart(label: string, xlabel: string, ylabel: string, marks: string) {
    return `<article><h3>${label}</h3><svg role="img" aria-label="${label}" viewBox="0 0 400 234">
    <path d="M28 28V200H382M28 114H382" fill="none" stroke="#afbec6"/>
    <text x="28" y="16">${ylabel}</text><text x="22" y="205" text-anchor="end">0</text><text x="380" y="225" text-anchor="end">${xlabel}</text>
    ${marks}</svg></article>`;
  }
  const position = (r: Row) => 28 + (354 * (r.sequence - first)) / (last - first);
  const orderLabel = `Run position ${first} → ${last}`;
  const maximum = Math.max(1, ...entries.map((r) => r.observed.ms ?? 0));
  const py = (v: number) => 200 - (172 * v) / maximum;
  const costKnown = entries.every((r) => r.observed.cost !== null);
  function performance() {
    if (!timings.length) return "";
    const diffs = timings.map((t) => t.rightMs - t.leftMs);
    const scale = Math.max(1, ...diffs.map(Math.abs));
    const rows = [...Map.groupBy(timings, (m) => m.task)]
      .map(([task, g]) => {
        const gaps = g.map((m) => m.rightMs - m.leftMs);
        return {
          task,
          gap: median(gaps)!,
          wins: gaps.filter((v) => v > 0).length,
          losses: gaps.filter((v) => v < 0).length,
          n: g.length,
        };
      })
      .sort((a, b) => b.gap - a.gap || a.task.localeCompare(b.task));
    const peak = Math.max(1, ...rows.map((r) => Math.abs(r.gap)));
    const tornado = rows
      .map(
        (r) =>
          `<tr><th><button data-task="${esc(r.task)}">${esc(r.task)}</button></th><td><div class="gap"><i class="series${r.gap > 0 ? 0 : 1}" style="width:${(50 * Math.abs(r.gap)) / peak}%"></i></div></td><td>${r.gap === 0 ? "Equal" : names[r.gap > 0 ? 0 : 1] + " by " + sec(Math.abs(r.gap))}</td></tr>`,
      )
      .join("");
    const units = rows
      .map(
        (r) =>
          `<button data-task="${esc(r.task)}" class="${r.wins === r.n ? "favor0" : r.losses === r.n ? "favor1" : ""}">${esc(r.task)}<br>${r.wins} : ${r.losses} · ${r.n - r.wins - r.losses} equal</button>`,
      )
      .join("");
    const firstText = timings.filter((t) =>
      sides.every((k) => {
        const o = t[k].observed;
        return o.firstMs !== null && o.firstMs <= o.ms!;
      }),
    );
    const phases = firstText.length
      ? sides.map((side, i) => {
          const wait =
            firstText.reduce((a, t) => a + t[side].observed.firstMs!, 0) / firstText.length;
          const total = firstText.reduce((a, t) => a + t[side].observed.ms!, 0) / firstText.length;
          return { wait, total, label: names[i] };
        })
      : [];
    const longest = Math.max(1, ...phases.map((p) => p.total));
    const split = phases
      .map(
        (p) =>
          `<p><b>${p.label}</b> · ${sec(p.wait)} before text + ${sec(p.total - p.wait)} after = ${sec(p.total)}</p><div class="track votes"><i class="series0" style="width:${(100 * p.wait) / longest}%"></i><i style="background:#88bcc2;width:${(100 * (p.total - p.wait)) / longest}%"></i></div>`,
      )
      .join("");
    const times = sides.map((side) =>
      timings.map((m) => m[side].observed.ms!).sort((a, b) => a - b),
    );
    const bins = times.map((list) => {
      const counts = Array<number>(24).fill(0);
      for (const t of list) {
        const k = Math.min(23, Math.floor((24 * t) / maximum));
        counts[k] = counts[k]! + 1;
      }
      return counts;
    });
    const maxCount = Math.max(...bins.flat());
    const q = (list: number[], p: number) => list[Math.max(0, Math.ceil(p * list.length) - 1)]!;
    const distributions = times
      .map((list, i) => {
        const px = (t: number) => 10 + (360 * t) / maximum;
        const marks = bins[i]!.map(
          (n, k) =>
            `<rect x="${10 + 15 * k}" y="${42 - (38 * n) / maxCount}" width="15" height="${(76 * n) / maxCount}" fill="${colors[i]}" opacity=".45"/>`,
        ).join("");
        return `<b>${names[i]}</b><svg viewBox="0 0 380 102" role="img" aria-label="Time distribution for ${names[i]}">${marks}
      <path stroke="#173046" d="M${px(list[0]!)} 42H${px(list.at(-1)!)}"/><rect x="${px(q(list, 0.25))}" y="35" width="${px(q(list, 0.75)) - px(q(list, 0.25))}" height="14" fill="white" stroke="#173046"/><path stroke="#173046" stroke-width="3" d="M${px(median(list)!)} 30v24"/><text x="10" y="98">0 s</text><text x="370" y="98" text-anchor="end">${sec(maximum)}</text></svg>`;
      })
      .join("");
    const curves = times
      .map(
        (list, i) =>
          `<polyline stroke="${colors[i]}" stroke-width="2.5" ${i ? 'stroke-dasharray="5 3"' : ""} fill="none" points="${Array.from({ length: 101 }, (_, k) => 28 + (354 * k) / 100 + "," + py(q(list, k / 100))).join(" ")}"/>`,
      )
      .join("");
    const timeline = ordered
      .map((list, i) =>
        list
          .map((r) =>
            r.observed.ms === null
              ? ""
              : `<circle cx="${position(r)}" cy="${py(r.observed.ms)}" r="3.5" opacity=".8" fill="${colors[i]}"><title>#${r.sequence} ${names[i]} · ${esc(r.task)} · ${sec(r.observed.ms)}</title></circle>`,
          )
          .join(""),
      )
      .join("");
    return `<section><h2>Where did the time go?</h2><p>${firstText.length}/${timings.length} pairs reported first text on both sides. Dark = mean time to first text, light = remaining time until CLI exit. Neither isolates reasoning time.</p>${split}
    <h3>How often did the difference matter?</h3><div id="tolerance" data-gaps="${diffs.join(",")}"><label for="margin">Treat gaps up to <output>1 s</output> as ties</label><input id="margin" type="range" step="0.5" min="0" max="${Math.max(1, Math.ceil(scale / 1000))}" value="1"/>
    <p>${keys} · matched completion times only.</p><div aria-live="polite">${toleranceBars(diffs, 1000)}</div></div></section>
    <section><h2>Distribution and run order</h2><p>${keys}. Mirrored histogram widths show counts in equal time bins. Boxes span the middle half; ticks mark medians and whiskers span the range. Sparse shapes need more observations.</p>
    <div class="panels diagnostic"><article>${distributions}</article>${chart("Time at each percentile", "Percentile 0 → 100 · second line dashed", "0 to " + sec(maximum), curves)}${chart("Did slow calls cluster?", orderLabel, "0 to " + sec(maximum), timeline)}</div><p>Run position is the saved trial order, not elapsed time. Task mix and transport delays can change over a run.</p></section>
    <section><h2>Was the same configuration faster every time?</h2><p>${keys}. Each tile shows faster counts in that order, then ties. Color means one side was faster in every timed pair. Select a task for evidence.</p><div class="tiles">${units}</div>
    <h3>Median paired time advantage</h3><p>Bars point toward the faster configuration. The scale extends ${sec(peak)} on either side of zero.</p><div class="scroll"><table><thead><tr><th>Task</th><th class="axis"><div class="ticks"><span>${names[0]}</span><span>${names[1]}</span></div></th><th>Shorter by</th></tr></thead><tbody>${tornado}</tbody></table></div></section>`;
  }
  function efficiency() {
    const bubbles = entries.filter((r) => r.observed.ms !== null && r.observed.output !== null);
    const maxOutput = Math.max(1, ...bubbles.map((r) => r.observed.output!));
    const maxCost = Math.max(...bubbles.map((r) => r.observed.cost ?? 0));
    const marks = bubbles
      .map((r) => {
        const i = r.key === pair.left ? 0 : 1;
        const radius = costKnown && maxCost ? 10 * Math.sqrt(r.observed.cost! / maxCost) : 4;
        const x = 28 + (354 * r.observed.output!) / maxOutput,
          y = py(r.observed.ms!);
        const tip = `<title>${names[i]} · ${esc(r.task)} #${r.repeat}: ${r.observed.output} tokens, ${sec(r.observed.ms!)} · ${r.outcome}${r.observed.cost === null ? "" : " · " + usd(r.observed.cost)}</title>`;
        return `<g stroke="${colors[i]}" fill="${colors[i]}" fill-opacity=".28">${r.outcome === "passed" ? `<circle cx="${x}" cy="${y}" r="${radius}">${tip}</circle>` : `<rect x="${x - radius * 0.886}" y="${y - radius * 0.886}" width="${radius * 1.772}" height="${radius * 1.772}">${tip}</rect>`}</g>`;
      })
      .join("");
    const bubble = bubbles.length
      ? chart(
          "Output length vs. time",
          "0 to " + maxOutput + " output tokens",
          "0 to " + sec(maximum),
          marks,
        )
      : "No output and time pairs.";
    let costs = "";
    if (costKnown) {
      const totals = ordered.map((list) => list.reduce((a, r) => a + r.observed.cost!, 0));
      const steps = [...Map.groupBy(samples, (m) => m.left.workload)].map(([label, g]) => ({
        label,
        value: g.reduce((a, t) => a + t.right.observed.cost! - t.left.observed.cost!, 0),
      }));
      let current = totals[0]!;
      const bars = [
        { label: names[0]!, start: 0, end: current, total: true },
        ...steps.map((s) => {
          const start = current;
          current += s.value;
          return { label: esc(s.label), start, end: current, total: false };
        }),
        { label: names[1]!, start: 0, end: totals[1]!, total: true },
      ];
      const peak = Math.max(...bars.map((b) => b.end)) || 1;
      const waterfall = bars
        .map(
          (b) =>
            `<div class="metric-row">${b.label}<b>${b.total ? usd(b.end) : signed(b.end - b.start, usd)}</b></div><div class="track"><i style="margin-left:${(100 * Math.min(b.start, b.end)) / peak}%;width:${(100 * Math.abs(b.end - b.start)) / peak}%;background:${b.total ? "#173046" : b.end > b.start ? "#904009" : "#096e76"}"></i></div>`,
        )
        .join("");
      const max = Math.max(...totals) || 1;
      const cumulative = ordered
        .map((list, i) => {
          let sum = 0;
          return `<path stroke="${colors[i]}" stroke-width="2.5" fill="none" d="M28 200${list
            .map((r) => {
              sum += r.observed.cost!;
              return "H" + position(r) + "V" + (200 - (172 * sum) / max);
            })
            .join("")}H382"/>`;
        })
        .join("");
      costs =
        chart("Cumulative estimated cost", orderLabel, "$0 to " + usd(max), cumulative) +
        `<article><h3>Cost difference by workload</h3><p>Start at the first total. Apply each change to reach the second total.</p>${waterfall}</article>`;
    }
    return `<section><h2>What went into the estimate?</h2><p>${keys}. Circles passed; squares failed. ${costKnown && maxCost ? "Area represents estimated cost." : "No size encoding: incomplete or zero estimates."} ${bubbles.length}/${entries.length} trials have both time and output. A correlation would not establish cause.</p><div class="panels diagnostic">${bubble}${costs}</div></section>`;
  }
  return {
    correctness,
    overview,
    performance: performance(),
    efficiency: efficiency(),
  };
}

export function toleranceBars(gaps: number[], limit: number) {
  const outer = Math.max(5000, limit * 2);
  const counts = [
    gaps.filter((v) => v > outer).length,
    gaps.filter((v) => v > limit && v <= outer).length,
    gaps.filter((v) => Math.abs(v) <= limit).length,
    gaps.filter((v) => v < -limit && v >= -outer).length,
    gaps.filter((v) => v < -outer).length,
  ];
  const labels = [
    "> " + outer / 1000 + " s",
    limit / 1000 + "–" + outer / 1000 + " s",
    "Within " + limit / 1000 + " s",
  ];
  const peak = Math.max(...counts);
  return counts
    .map(
      (n, i) =>
        `<div class="bin"><span>${i < 2 ? "●" : i > 2 ? "◆" : "≈"} ${labels[Math.min(i, 4 - i)]}</span><div class="gap"><i class="${i < 2 ? "series0" : i > 2 ? "series1" : "neutral"}" style="width:${(50 * n) / peak}%"></i></div><b>${n}</b></div>`,
    )
    .join("");
}
