import type { pairs, rows } from "./report.js";

type Row = ReturnType<typeof rows>[number];
type Escape = (value: unknown) => string;
type Median = (values: number[]) => number | null;

// Serialized into the offline page. Only compare observations within this run.
export function dashboard(
  data: Row[],
  esc: Escape,
  median: Median,
  controls?: HTMLElement,
) {
  const levels = ["medium", "high", "xhigh"] as const;
  const usable = data.filter(
    (r) =>
      r.verified === "confirmed" &&
      (r.outcome === "passed" || r.outcome === "failed"),
  );
  const setup = (r: Row) => [r.harness, r.provider, r.profile].join(" · ");
  const slot = (r: Row) => JSON.stringify([r.task, r.repeat]);
  function align(groups: Row[][]) {
    const indexes = groups.map(
      (group) => new Map(group.map((r) => [slot(r), r])),
    );
    if (indexes.some((m, i) => m.size !== groups[i]!.length)) return [];
    const common = [...indexes[0]!.keys()].filter((k) =>
      indexes.every((m) => m.has(k)),
    );
    return common.length
      ? indexes.map((m) => common.map((k) => m.get(k)!))
      : [];
  }
  const money = (v: number) => "$" + Number(v.toPrecision(4));
  const seconds = (v: number) => Number((v / 1000).toFixed(3)) + " s";
  const percent = (v: number) => Number((100 * v).toFixed(1)) + "%";
  function metrics(group: Row[]) {
    const passes = group.filter((r) => r.outcome === "passed").length;
    const times = group.map((r) => r.observed.ms);
    const costs = group.map((r) => r.observed.cost);
    const reasoning = group.map((r) => r.observed.reasoning);
    return {
      passes,
      rate: passes / group.length,
      latency: times.every((t) => t !== null) ? median(times) : null,
      cost: costs.every((t) => t !== null)
        ? costs.reduce((a, b) => a + b, 0)
        : null,
      tokens: reasoning.every((t) => t !== null) ? median(reasoning) : null,
    };
  }
  function effortCharts() {
    const intro = `<h2>What changes with reasoning effort?</h2><p>Compare levels within a model, harness, provider and profile. Each block matches confirmed, graded trials by task and repetition across its measured levels. Scales are shared by column. Effort is a setting, not a token count. Unknown means telemetry is incomplete.</p>`;
    const cohorts = [...Map.groupBy(data, (r) => r.model + " · " + setup(r))]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, group]) => {
        const eligible = usable.filter(
          (r) => r.model + " · " + setup(r) === key,
        );
        const present = levels.filter((level) =>
          eligible.some((r) => r.effort === level),
        );
        const aligned = present.length
          ? align(
              present.map((level) =>
                eligible.filter((r) => r.effort === level),
              ),
            )
          : [];
        const n = aligned[0]?.length ?? 0;
        return {
          key,
          group,
          present,
          aligned,
          n,
          values: aligned.map(metrics),
        };
      });
    const all = cohorts.flatMap((c) => c.values);
    const blocks = cohorts
      .map(({ key, group, present, aligned, n, values }, index) => {
        const fields = [
          ["rate", "Pass rate", percent],
          ["latency", "Median time", seconds],
          ["cost", "Estimated total", money],
          ["tokens", "Median reasoning tokens", (v: number) => String(v)],
        ] as const;
        const charts = fields
          .map(([field, title, format]) => {
            const max =
              field === "rate"
                ? 1
                : Math.max(...all.flatMap((v) => v[field] ?? [])) || 1;
            return `<article><h3>${title}</h3>${levels
              .map((level) => {
                const v = values[present.indexOf(level)];
                const amount = v?.[field];
                const unavailable = group.some((r) => r.effort === level)
                  ? v
                    ? "Unknown"
                    : "No match"
                  : "Not in selection";
                const label =
                  amount == null
                    ? unavailable
                    : format(amount) +
                      (field === "rate" ? ` · ${v!.passes}/${n}` : "");
                return `<div class="metric-row"><span>${level}</span><strong>${label}</strong></div>${amount == null ? '<div class="track missing"></div>' : `<div class="track"><i class="series${index % 2}" style="width:${(100 * amount) / max}%"></i></div>`}`;
              })
              .join("")}</article>`;
          })
          .join("");
        const delta = (
          before: number | null,
          after: number | null,
          format: (v: number) => string,
        ) =>
          before === null || after === null
            ? "unknown"
            : (after > before ? "+" : after < before ? "−" : "") +
              format(Math.abs(after - before));
        const changes = values
          .slice(1)
          .map((b, i) => {
            const a = values[i]!;
            const rescued = aligned[i]!.filter(
              (r, j) =>
                r.outcome === "failed" &&
                aligned[i + 1]![j]!.outcome === "passed",
            ).length;
            const regressed = rescued + a.passes - b.passes;
            const price =
              a.cost !== null &&
              b.cost !== null &&
              b.passes > a.passes &&
              b.cost > a.cost
                ? ` · ${money((b.cost - a.cost) / (b.passes - a.passes))} per additional pass`
                : "";
            return `<p><b>${present[i]} → ${present[i + 1]}</b> · ${rescued} fail → pass, ${regressed} pass → fail · ${delta(a.rate, b.rate, (v) => Number((100 * v).toFixed(1)) + " pp")} · median time ${delta(a.latency, b.latency, seconds)} · cost ${delta(a.cost, b.cost, money)}${price}</p>`;
          })
          .join("");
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

  function instructionCharts() {
    const files = new Map(
      data.map((r) => [r.harness + " · " + r.profile, r.instructionFiles]),
    );
    const legend = [...files]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        ([p, names]) =>
          `<li><b>${esc(p)}</b> · ${esc(names.join(" + ") || "no extra instructions")}</li>`,
      )
      .join("");
    const intro = `<section><h2>Do instructions improve the result?</h2><p>Profiles add file text to the prompt. This tests supplied guidance, not automatic skill discovery or whether the agent followed every instruction.</p><ul>${legend}</ul>`;
    const complete = (r: Row) =>
      r.started &&
      r.verified === "confirmed" &&
      r.observed.status === "completed";
    const graded = (r: Row) =>
      complete(r) && (r.grade === "passed" || r.grade === "failed");

    function card(a: Row[], b: Row[]) {
      const { profile: before, instructionFiles: base } = a[0]!;
      const { profile: after, instructionFiles: added } = b[0]!;
      const change = added
        .filter((f) => !base.includes(f))
        .map((f) => f.split("/")[1] ?? f);
      const title = `<h3>${esc(before)} → ${esc(after)}</h3><p>Add ${esc(change.join(" + "))}</p>`;
      const n = new Set([...a, ...b].map(slot)).size;
      if ([a, b].some((list) => new Set(list.map(slot)).size !== list.length)) {
        return `<article>${title}Duplicate task/repetition. Comparison withheld.</article>`;
      }
      const [left = [], right = []] = align([
        a.filter(complete),
        b.filter(complete),
      ]);
      const matched = left.flatMap((r, i) =>
        graded(r) && graded(right[i]!) ? [[r, right[i]!] as const] : [],
      );
      const count = matched.length;
      const rescued = matched.filter(
        ([x, y]) => x.grade === "failed" && y.grade === "passed",
      ).length;
      const lost = matched.filter(
        ([x, y]) => x.grade === "passed" && y.grade === "failed",
      ).length;
      const ties = count - rescued - lost;
      const passes = matched.filter(([x]) => x.grade === "passed").length;
      const delta = rescued - lost;
      const verdict =
        delta === 0
          ? "Same pass rate"
          : delta > 0
            ? "Higher pass rate"
            : "Lower pass rate";
      const checks = matched.filter(
        ([x, y]) =>
          x.behavior && y.behavior && x.behavior.total === y.behavior.total,
      );
      const total = checks.reduce((s, [x]) => s + x.behavior!.total, 0);
      const behaviors = (i: 0 | 1) =>
        checks.reduce((s, pair) => s + pair[i].behavior!.passed, 0);
      const scoreRows = Object.keys(a[0]!.qualityScores)
        .map((criterion) => {
          const scores = left.flatMap((x, i) => {
            const l = x.qualityScores[criterion],
              r = right[i]!.qualityScores[criterion];
            return l == null || r == null ? [] : [r - l];
          });
          if (!scores.length) return "";
          const mean = scores.reduce((s, v) => s + v, 0) / scores.length;
          return `<div class="metric-row"><span>${esc(criterion)}</span><strong>${mean > 0 ? "+" : ""}${mean.toFixed(2)} · ${scores.length}/${left.length} rated pairs</strong></div>`;
        })
        .join("");
      const quality = scoreRows
        ? `<h3>Blind ratings · mean change out of 4</h3>${scoreRows}`
        : "<p>No paired human ratings. Use review.html to rate both responses.</p>";
      const stats = [left, right].map(metrics);
      const values = (key: "cost" | "latency", fmt: (n: number) => string) =>
        stats
          .map((m) => (m[key] === null ? "unknown" : fmt(m[key])))
          .join(" → ");
      return (
        `<article>${title}<p>Confirmed completions: ${a.filter(complete).length}/${n} → ${b.filter(complete).length}/${n}<br>${left.length}/${n} completed pairs · ${count}/${n} automatically graded pairs</p>` +
        (count
          ? `<strong>${verdict}: ${passes}/${count} → ${passes + delta}/${count} passed · ${delta > 0 ? "+" : ""}${((100 * delta) / count).toFixed(1)} pp</strong>
          <div class="track votes" aria-hidden="true"><i style="background:#096e76;width:${(100 * rescued) / count}%"></i><i style="background:#d5e1e5;width:${(100 * ties) / count}%"></i><i style="background:#ad3044;width:${(100 * lost) / count}%"></i></div>
          <div class="split"><b>${rescued} improved</b><span>${ties} unchanged</span><b>${lost} regressed</b></div>`
          : "<p>No matched automated grades.</p>") +
        (total
          ? `<p>Behavior checks: ${behaviors(0)}/${total} → ${behaviors(1)}/${total} · ${checks.length} pairs</p>`
          : "") +
        (left.length
          ? `<p>Median time: ${values("latency", seconds)}<br>Estimated total: ${values("cost", money)}</p>`
          : "") +
        quality +
        `</article>`
      );
    }

    const blocks: string[] = [];
    const cohorts = Map.groupBy(data, (r) =>
      [
        r.model,
        r.effort,
        r.harness,
        r.provider,
        r.turns ? `${r.turns} turns` : "closed book",
      ].join(" · "),
    );
    for (const [key, group] of [...cohorts].sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      const arms = [...Map.groupBy(group, (r) => r.profile)].sort(
        ([nameA, a], [nameB, b]) =>
          a[0]!.instructionFiles.length - b[0]!.instructionFiles.length ||
          nameA.localeCompare(nameB),
      );
      if (arms.length < 2) continue;
      const contrasts: string[] = [];
      // Compare strict subsets only. Replacing one skill with another is not an addition.
      for (const [i, [, a]] of arms.entries()) {
        const base = a[0]!.instructionFiles;
        for (const [, b] of arms.slice(i + 1)) {
          const added = b[0]!.instructionFiles;
          if (
            added.length > base.length &&
            base.every((f) => added.includes(f))
          )
            contrasts.push(card(a, b));
        }
      }
      const slots = [...Map.groupBy(group, slot).values()].sort(
        (a, b) =>
          a[0]!.task.localeCompare(b[0]!.task) || a[0]!.repeat - b[0]!.repeat,
      );
      if (!contrasts.length) continue;
      const cells = slots
        .map((records) => {
          const r = records[0]!;
          return `<tr><th><button data-task="${esc(r.task)}">${esc(r.task)} #${r.repeat}</button></th>${arms
            .map(([p]) => {
              const found = records.filter((x) => x.profile === p);
              if (found.length !== 1)
                return `<td>${found.length ? "Duplicate" : "Missing"}</td>`;
              const x = found[0]!;
              const label =
                x.observed.status !== "completed"
                  ? x.observed.status
                  : x.verified !== "confirmed"
                    ? x.verified
                    : x.grade;
              return `<td><button class="${graded(x) ? x.grade : ""}" data-key="${esc(x.key)}" data-task="${esc(x.task)}">${esc(label)}${x.behavior ? ` · ${x.behavior.passed}/${x.behavior.total}` : ""}</button></td>`;
            })
            .join("")}</tr>`;
        })
        .join("");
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

  function simulate() {
    const title =
      "<h2>Route by category</h2><p>Replay measured answers, not new requests. Change a category’s configuration to see what would have happened on these same trials. A policy chosen after seeing the answers needs a separate evaluation.</p>";
    const keys = [...new Set(data.map((r) => r.key))].sort((a, b) =>
      a.localeCompare(b),
    );
    const unavailable = (note: string) =>
      `<section>${title}<p>${note}</p></section>`;
    if (new Set(data.map(setup)).size !== 1 || keys.length < 2)
      return unavailable(
        "Select one harness, provider and profile with at least two configurations. Leave the model or effort filter open.",
      );
    const groups = align(keys.map((k) => usable.filter((r) => r.key === k)));
    if (!groups.length)
      return unavailable(
        "No shared confirmed, graded repetitions across these configurations.",
      );
    const first = groups[0]!;
    const categories = [...new Set(first.map((r) => r.category))].sort();
    const choices = categories.map((_, i) =>
      Number(controls?.querySelectorAll("select")[i]?.value ?? 0),
    );
    const routed = first.map(
      (r, j) => groups[choices[categories.indexOf(r.category)]!]![j]!,
    );
    const priorities = ["Correctness", "Speed", "Savings"];
    const weights = priorities.map((_, i) =>
      Number(controls?.querySelectorAll("input")[i]?.value ?? [60, 20, 20][i]),
    );
    const sum = weights.reduce((a, b) => a + b, 0);
    const strategies = [...groups, routed].map(metrics);
    function relative(key: "latency" | "cost") {
      const values = strategies.map((s) => s[key]);
      if (!values.every((v) => v !== null)) return values.map(() => null);
      const best = Math.min(...values);
      return values.map((v) => (v === 0 ? 1 : best / v));
    }
    const speed = relative("latency"),
      savings = relative("cost");
    const results =
      `<div class="scroll"><table><thead><tr><th>Strategy</th><th>Passes</th><th>Median time</th><th>Estimated cost</th><th>Preference score / 100</th></tr></thead><tbody>` +
      strategies
        .map((s, i) => {
          const scores = [s.rate, speed[i], savings[i]];
          const ok =
            sum > 0 && scores.every((v, j) => v != null || !weights[j]);
          const score = ok
            ? scores.reduce<number>(
                (a, v, j) => a + (100 * (v ?? 0) * weights[j]!) / sum,
                0,
              )
            : null;
          return `<tr><th>${i === keys.length ? "Your route" : esc(keys[i])}</th><td>${s.passes}/${first.length} · ${percent(s.rate)}</td><td>${s.latency === null ? "Unknown" : seconds(s.latency)}</td><td>${s.cost === null ? "Unknown" : money(s.cost)}</td><td>${score === null ? "Unavailable" : `${score.toFixed(1)}<div class="track"><i class="series0" style="width:${score}%"></i></div>`}</td></tr>`;
        })
        .join("") +
      "</tbody></table></div>";
    if (controls) return results;
    const selectors = categories
      .map(
        (c) =>
          `<label>${esc(c)}<select>${keys.map((k, i) => `<option value="${i}">${esc(k)}</option>`).join("")}</select></label>`,
      )
      .join("");
    const sliders = priorities
      .map(
        (t, i) =>
          `<label for="weight-${i}">${t} weight <output>${weights[i]}</output><input id="weight-${i}" type="range" value="${weights[i]}" min="0" max="100"></label>`,
      )
      .join("");
    return `<section id="routing">${title}<p>${first.length} matched trials per strategy · ${first.length * keys.length}/${data.length} selected records used. Initially all categories use the first configuration.</p><div class="route-grid">${selectors}</div><h3>How do your priorities change the ranking?</h3><div class="metrics">${sliders}</div><div id="strategies" aria-live="polite">${results}</div><p>Scores average pass rate, fastest median divided by median time, and lowest estimated cost divided by cost, weighted by your sliders. A zero minimum scores 1 for zero and 0 otherwise. Set a weight to zero to ignore a missing measure. Scores reflect your preferences, not statistical evidence.</p></section>`;
  }
  return {
    reasoning: controls ? "" : effortCharts(),
    instructions: controls ? "" : instructionCharts(),
    simulator: simulate(),
  };
}

// Each plot below uses the same selected, confirmed pairs as the correctness comparison.
export function diagnostics(
  pair: ReturnType<typeof pairs>[number],
  names: [string, string],
  esc: Escape,
  median: Median,
) {
  const { samples, timings } = pair;
  const sides = ["left", "right"] as const;
  const colors = ["#096e76", "#7046ac"];
  const sec = (ms: number) => Number((ms / 1000).toFixed(2)) + " s";
  const usd = (v: number) => "$" + Number(v.toPrecision(4));
  const signed = (n: number, format: (v: number) => string) =>
    (n < 0 ? "−" : n > 0 ? "+" : "") + format(Math.abs(n));
  const keys = names
    .map(
      (name, i) =>
        `<b style="color:${colors[i]}">${i === 0 ? "●" : "◆"} ${name}</b>`,
    )
    .join(" · ");
  const agreement = samples.filter((m) => m.leftPass === m.rightPass).length;
  const grid = [1, 0]
    .map(
      (a) =>
        `<tr><th>${a ? "Pass" : "Fail"}</th>${[1, 0]
          .map((b) => {
            const n = samples.filter(
              (m) => m.leftPass === a && m.rightPass === b,
            ).length;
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
            const any = complete.filter((g) =>
              g.some((m) => m[side].outcome === "passed"),
            ).length;
            const every = complete.filter((g) =>
              g.every((m) => m[side].outcome === "passed"),
            ).length;
            return `<b>${names[i]}</b><div>At least once: ${any}/${complete.length} · Every time: ${every}/${complete.length} · Mixed: ${any - every}</div><div class="track votes"><i class="series${i}" style="width:${(100 * every) / complete.length}%"></i><i class="series${i}" style="opacity:.38;width:${(100 * (any - every)) / complete.length}%"></i></div>`;
          })
          .join(
            "",
          )}<p>Solid = passed every time. Light = mixed. Gray = never passed.</p>`
      : "";
  const correctness = `<section><h2>Did they pass the same trials?</h2><p>The two configurations agreed on ${agreement}/${samples.length} outcomes. Rows: ${names[0]}. Columns: ${names[1]}. Each repetition counts here.</p><table><thead><tr><th>Outcome</th><th>Pass</th><th>Fail</th></tr></thead><tbody>${grid}</tbody></table>${reliability}</section>`;
  const categoryRows = [...Map.groupBy(samples, (m) => m.category)]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([category, g]) => {
      const diff = (
        f: (row: Row) => number | null,
        mode: "median" | "mean" | "total",
      ) => {
        const values = sides.map((side) => g.map((m) => f(m[side])));
        if (values.some((list) => list.includes(null))) return null;
        const [a, b] = values.map((list) => {
          const nums = list.filter((v) => v !== null);
          return mode === "median"
            ? median(nums)!
            : nums.reduce((a, b) => a + b, 0) /
                (mode === "mean" ? nums.length : 1);
        });
        return a! - b!;
      };
      const cell = (
        value: number | null,
        fmt: (v: number) => string,
        higher = false,
      ) => {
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
  const entries = samples
    .flatMap((m) => [m.left, m.right])
    .sort((a, b) => a.sequence - b.sequence);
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
  const position = (r: Row) =>
    28 + (354 * (r.sequence - first)) / (last - first);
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
            firstText.reduce((a, t) => a + t[side].observed.firstMs!, 0) /
            firstText.length;
          const total =
            firstText.reduce((a, t) => a + t[side].observed.ms!, 0) /
            firstText.length;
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
    const q = (list: number[], p: number) =>
      list[Math.max(0, Math.ceil(p * list.length) - 1)]!;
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
    const bubbles = entries.filter(
      (r) => r.observed.ms !== null && r.observed.output !== null,
    );
    const maxOutput = Math.max(1, ...bubbles.map((r) => r.observed.output!));
    const maxCost = Math.max(...bubbles.map((r) => r.observed.cost ?? 0));
    const marks = bubbles
      .map((r) => {
        const i = r.key === pair.left ? 0 : 1;
        const radius =
          costKnown && maxCost ? 10 * Math.sqrt(r.observed.cost! / maxCost) : 4;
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
      const totals = ordered.map((list) =>
        list.reduce((a, r) => a + r.observed.cost!, 0),
      );
      const steps = [...Map.groupBy(samples, (m) => m.left.workload)].map(
        ([label, g]) => ({
          label,
          value: g.reduce(
            (a, t) => a + t.right.observed.cost! - t.left.observed.cost!,
            0,
          ),
        }),
      );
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
        chart(
          "Cumulative estimated cost",
          orderLabel,
          "$0 to " + usd(max),
          cumulative,
        ) +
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
