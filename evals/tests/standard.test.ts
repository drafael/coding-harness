import { expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { empty, type Result, type Options } from "../src/model.js";
import { conclusions, rows } from "../src/analysis.js";
import { pairs } from "../src/statistics.js";
import { execFileSync } from "node:child_process";
import { isolationCheck, workspace } from "../src/workspace.js";
import { observe } from "../src/observation.js";
import { grade } from "../src/grading.js";
import { matrix } from "../src/planning.js";
import { allTasks } from "../src/catalog.js";
import { problems } from "../src/problems.js";
import { standard, traces } from "../src/standard.js";
import { promptFor } from "../src/cases.js";

test("standard schedules distinct automatically graded cases and keeps the smoke suite separate", () => {
  const run = matrix(
    {
      harness: ["pi"],
      model: ["gpt-6-luna", "gpt-6.2-sol"],
      profile: "controlled",
      effort: ["high"],
      suite: "standard",
      seconds: 120,
      repeat: 3,
    },
    {
      pi: {
        provider: "openai-codex",
        models: { "gpt-6-luna": null, "gpt-6.2-sol": null },
      },
    },
  );
  expect(run.trials).toHaveLength(192);
  const all = allTasks();
  expect(new Set(all.map((c) => c.id)).size).toBe(all.length);
  expect(new Set(run.trials.map((r) => r.task)).size).toBe(32);
  expect(standard.every((t) => !t.human)).toBe(true);
  for (const trace of traces) {
    const prompt = promptFor(standard.find((t) => t.id === trace.id)!);
    expect(prompt).not.toContain("Expected output:");
    const actual = execFileSync(process.execPath, ["--input-type=module", "-e", trace.source], {
      encoding: "utf8",
    });
    expect(JSON.parse(actual)).toStrictEqual(trace.expected);
  }
});

const comparison: Options = {
  harness: ["pi"],
  model: ["gpt-6-luna", "gpt-6.2-sol"],
  profile: "controlled",
  effort: ["high"],
  suite: "standard",
  repeat: 3,
  seconds: 120,
};
function outcomes(wins: number, losses: number) {
  const data: Result[] = [];
  for (const [i, task] of standard.entries()) {
    for (const [side, model] of comparison.model.entries()) {
      const failed = side === 1 ? i < wins : i >= wins && i < wins + losses;
      for (let repeat = 1; repeat <= comparison.repeat; repeat++)
        data.push({
          task: task.id,
          category: task.category,
          id: randomUUID(),
          repeat,
          harness: "pi",
          provider: "openai-codex",
          model,
          effort: "high",
          profile: "controlled",
          started: true,
          grade: failed ? "failed" : "passed",
          checks: [],
          changed: [],
          observed: {
            ...empty(),
            status: "completed",
            model,
            effort: "high",
            provider: "openai-codex",
          },
        });
    }
  }
  return rows(data, {});
}
test("no conclusion from ceiling scores or from counting repeated answers as new wins", () => {
  expect(conclusions(outcomes(0, 0), comparison)[0]).toContain("32 ties");
  expect(conclusions(outcomes(5, 0), comparison)[0]).toContain("Inconclusive");
  const full = outcomes(6, 0);
  expect(conclusions(full, comparison)[0]).toContain(
    "Task advantage on this suite: pi · gpt-6-luna",
  );
  expect(conclusions(full, comparison)[0]).toContain("0.0313");
  expect(conclusions(full, { ...comparison, harness: ["pi", "codex"] })[0]).toContain(
    "Inconclusive",
  );
  expect(conclusions(outcomes(0, 10), comparison)[0]).toContain(
    "Task advantage on this suite: pi · gpt-6.2-sol",
  );
});
test("missing, unconfirmed and duplicated pairs cannot support a lead", () => {
  const full = outcomes(20, 1);
  const first = full[0]!,
    rest = full.slice(1);
  expect(conclusions(rest, comparison)[0]).toContain("Inconclusive");
  for (const change of [{ started: false }, { turns: 8 }]) {
    expect(conclusions([{ ...first, ...change }, ...rest], comparison)[0]).toContain(
      "Inconclusive",
    );
  }
  expect(conclusions([...rest, { ...first, verified: "unconfirmed" }], comparison)[0]).toContain(
    "Inconclusive",
  );
  expect(conclusions([...rest, rest[0]!], comparison)[0]).toContain("Inconclusive");
  expect(conclusions(full, { ...comparison, suite: "smoke" })).toEqual([]);
});

test("human feedback cannot turn a missing grade into a decisive loss", () => {
  const results = outcomes(6, 0);
  const missing = results.find((r) => r.grade === "failed")!;
  missing.grade = "inconclusive";
  missing.checks = ["Evaluation error: Missing grader output"];

  const reviewed = rows(results, {
    [missing.id]: { decision: "fail", scores: [1, null, null, null, null], notes: "" },
  });

  expect(conclusions(reviewed, comparison)[0]).toContain("Inconclusive");
  expect(reviewed.find((r) => r.id === missing.id)?.outcome).toBe("inconclusive");
});

test("sorting evidence cannot change the task bootstrap interval", () => {
  const data = outcomes(0, 0)
    .filter((r) => r.repeat === 1)
    .slice(0, 28)
    .map((r, i): Result => ({ ...r, grade: i % 5 === 0 ? "failed" : "passed" }));
  const original = rows(data, {});
  const sorted = original.toSorted((a, b) => a.task.localeCompare(b.task));

  const interval = pairs(original)[0]!.interval;
  expect(interval).not.toBeNull();
  expect(pairs(sorted)[0]!.interval).toEqual(interval);
});

// Independent working submissions catch wrong expected values, invalid signatures
// and fixture/executor mismatches. Serialize only these self-contained functions.
type Span = [number, number];
const solutions = {
  "round-even"(s: string) {
    const sign = s.startsWith("-") ? -1n : 1n;
    const [i, f = ""] = s.replace("-", "").split(".");
    const scale = 10n ** BigInt(f.length),
      num = BigInt(i + f) * 100n;
    const q = num / scale,
      r = (num % scale) * 2n;
    return String(sign * (q + BigInt(r > scale || (r === scale && q % 2n === 1n))));
  },
  allocate([n, ws]: [number, number[]]) {
    const total = ws.reduce((a, b) => a + BigInt(b), 0n);
    const p = ws.map((w) => BigInt(Math.abs(n)) * BigInt(w));
    const shares = p.map((x) => Number(x / total));
    const left = Math.abs(n) - shares.reduce((a, b) => a + b);
    const order = ws.map((_, i) => i).sort((a, b) => Number((p[b]! % total) - (p[a]! % total)));
    return shares.map((s, i) => (s + Number(order.indexOf(i) < left)) * Math.sign(n));
  },
  version([s, t]: [string, string]) {
    function parts(v: string) {
      return v.split("+")[0]!.split(/-(.*)/, 2);
    }
    const [a, p] = parts(s),
      [b, q] = parts(t);
    function cmp(l: string, r: string) {
      const x = l.split("."),
        y = r.split(".");
      for (let i = 0; i < Math.min(x.length, y.length); i++) {
        const u = x[i]!,
          v = y[i]!;
        if (u === v) continue;
        const m = /^\d+$/.test(u),
          n = /^\d+$/.test(v);
        if (m !== n) return m ? -1 : 1;
        return (m ? BigInt(u) < BigInt(v) : u < v) ? -1 : 1;
      }
      return Math.sign(x.length - y.length);
    }
    return cmp(a!, b!) || (p && q ? cmp(p, q) : Number(!p) - Number(!q));
  },
  billing([n, tiers, d]: [number, [number | null, number][], number]) {
    let total = 0,
      start = 0;
    for (const [end, cost] of tiers) {
      const next = Math.min(end ?? n, n);
      total += cost * (next - start);
      start = next;
    }
    return Math.round((total * (10000 - d)) / 10000);
  },
  csv(s: string) {
    const rows: string[][] = [];
    let row: string[] = [],
      word = "",
      quoted = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '"') {
        if (quoted && s[i + 1] === '"') {
          word += '"';
          i++;
        } else quoted = !quoted;
      } else if (!quoted && (ch === "," || ch === "\n")) {
        row.push(word);
        word = "";
        if (ch === "\n") {
          rows.push(row);
          row = [];
        }
      } else if (quoted || ch !== "\r") word += ch;
    }
    if (s && !s.endsWith("\n")) rows.push([...row, word]);
    return rows;
  },
  pointer([root, path]: [unknown, string]) {
    if (!path) return [root];
    if (!path.startsWith("/") || /~(?![01])/.test(path)) return [];
    for (const token of path.slice(1).split("/")) {
      const key = token.replaceAll("~1", "/").replaceAll("~0", "~");
      if (!root || typeof root !== "object" || !Object.hasOwn(root, key)) return [];
      if (Array.isArray(root) && !/^(0|[1-9]\d*)$/.test(key)) return [];
      root = Reflect.get(root, key);
    }
    return [root];
  },
  utf8([s, n]: [string, number]) {
    let out = "";
    for (const { segment } of new Intl.Segmenter().segment(s)) {
      n -= Buffer.byteLength(segment);
      if (n < 0) break;
      out += segment;
    }
    return out;
  },
  expand([s, vars]: [string, Record<string, string>]) {
    function sub(s: string, seen: string[]): string {
      return s.replace(/\$\$|\$\{([a-z]+)\}/g, (m, k: string) => {
        if (m === "$$") return "$";
        if (!Object.hasOwn(vars, k) || seen.includes(k)) throw Error();
        return sub(vars[k]!, [...seen, k]);
      });
    }
    try {
      return sub(s, []);
    } catch {
      return null;
    }
  },
  peak(xs: Span[]) {
    let max = 0,
      when: number | null = null;
    for (const t of xs.map((x) => x[0]).sort((a, b) => a - b)) {
      const n = xs.filter(([s, e]) => s <= t && t < e).length;
      if (n > max) {
        max = n;
        when = t;
      }
    }
    return [max, when];
  },
  subtract([open, closed]: [Span[], Span[]]) {
    const dates = [...new Set([...open, ...closed].flat())].sort((a, b) => a - b);
    const out: Span[] = [];
    for (const [i, t] of dates.slice(0, -1).entries()) {
      const covers = ([s, e]: Span) => s <= t && t < e;
      if (open.some(covers) && !closed.some(covers)) {
        const last = out.at(-1);
        if (last?.[1] === t) last[1] = dates[i + 1]!;
        else out.push([t, dates[i + 1]!]);
      }
    }
    return out;
  },
  rolling([w, k, events]: [number, number, [number, string][]]) {
    const accepted: [number, string][] = [];
    return events.map(([t, u]) => {
      if (accepted.filter(([s, v]) => v === u && s > t - w).length >= k) return false;
      accepted.push([t, u]);
      return true;
    });
  },
  sessions([gap, events]: [number, [string, number][]]) {
    const out: [string, number, number, number][] = [];
    for (const [user, t] of [...events].sort(
      ([a, s], [b, t]) => s - t || (a < b ? -1 : a > b ? 1 : 0),
    )) {
      const current = out.findLast((r) => r[0] === user);
      if (current && t - current[2] <= gap) {
        current[2] = t;
        current[3]++;
      } else out.push([user, t, t, 1]);
    }
    return out;
  },
  dedupe([ttl, events]: [number, [number, string, string][]]) {
    const accepted: number[] = [];
    events.forEach(([t, a, b], i) => {
      if (
        !accepted.some((j) => events[j]![0] + ttl > t && events[j]![1] === a && events[j]![2] === b)
      )
        accepted.push(i);
    });
    return accepted;
  },
  lru([capacity, ops]: [number, [number, string, number?, number?][]]) {
    const cache = new Map<string, { end: number; value: number }>(),
      out = [];
    for (const [time, key, value, ttl] of ops) {
      for (const [k, v] of cache) if (v.end <= time) cache.delete(k);
      const hit = cache.get(key);
      cache.delete(key);
      if (ttl === undefined) {
        out.push(hit?.value ?? null);
        if (hit) cache.set(key, hit);
      } else if (ttl) cache.set(key, { end: time + ttl, value: value! });
      if (cache.size > capacity) cache.delete(cache.keys().next().value!);
    }
    return out;
  },
  inventory([stock, events]: [number, [string, string, number][]]) {
    const booked = new Map<string, number>();
    const result = events.map(([op, id, n]) => {
      if (op === "reserve") {
        if (booked.has(id) || stock < n) return false;
        stock -= n;
        booked.set(id, n);
        return true;
      }
      const size = booked.get(id);
      if (!size) return false;
      if (op === "release") stock += size;
      booked.set(id, 0);
      return true;
    });
    return [stock, result];
  },
  breaker([k, cool, events]: [number, number, [number, boolean][]]) {
    let failures = 0,
      until = -Infinity;
    return events.map(([t, ok]) => {
      if (t < until) return "skip";
      if (ok) {
        failures = 0;
        return "ok";
      }
      if (++failures >= k) until = t + cool;
      return "fail";
    });
  },
  "build-order"([names, edges]: [string[], [string, string][]]) {
    const pending = new Set([...names].sort()),
      out = [];
    if (edges.flat().some((n) => !pending.has(n))) return null;
    while (pending.size) {
      const next = [...pending].find((n) => !edges.some(([a, b]) => n === a && pending.has(b)));
      if (next === undefined) return null;
      pending.delete(next);
      out.push(next);
    }
    return out;
  },
  route([start, end, edges]: [string, string, [string, string][]]) {
    const queue = [[start]],
      seen = new Set();
    for (const path of queue) {
      const last = path.at(-1);
      if (last === end) return path;
      if (seen.has(last)) continue;
      seen.add(last);
      for (const n of edges
        .filter(([a]) => a === last)
        .map((e) => e[1])
        .sort())
        queue.push([...path, n]);
    }
    return [];
  },
  affected([seeds, edges, stop]: [string[], [string, string][], string[]]) {
    const result = new Set(seeds);
    for (const n of result)
      if (seeds.includes(n) || !stop.includes(n))
        for (const [a, b] of edges) if (n === b) result.add(a);
    return [...result].sort();
  },
  aliases(edges: [string, string][]) {
    const ids = [...new Set(edges.flat())].sort(),
      group = new Map(ids.map((x) => [x, x]));
    for (const [a, b] of edges) {
      const source = group.get(a)!;
      for (const x of ids) if (group.get(x) === source) group.set(x, group.get(b)!);
    }
    return [...Map.groupBy(ids, (x) => group.get(x)).values()];
  },
  "merge-patch"([target, patch]: [unknown, unknown]) {
    function merge(base: unknown, p: unknown): unknown {
      if (!p || typeof p !== "object" || Array.isArray(p)) return p;
      const m = new Map(
        Object.entries(base && typeof base === "object" && !Array.isArray(base) ? base : {}),
      );
      for (const [k, v] of Object.entries(p))
        if (v === null) m.delete(k);
        else m.set(k, merge(m.get(k), v));
      return Object.fromEntries(m);
    }
    return merge(target, patch);
  },
  cursor([rows, cursor, n]: [[number, string][], [number, string] | null, number]) {
    return rows
      .filter(([t, id]) => !cursor || t < cursor[0] || (t === cursor[0] && id > cursor[1]))
      .sort(([s, a], [t, b]) => t - s || (a < b ? -1 : 1))
      .slice(0, n)
      .map((r) => r[1]);
  },
  reconcile(events: [string, number, string | null][]) {
    const result = new Map<string, string | null>();
    for (const [k, , v] of [...events].sort((a, b) => a[1] - b[1])) result.set(k, v);
    return [...result.keys()]
      .sort()
      .filter((k) => result.get(k) !== null)
      .map((k) => [k, result.get(k)]);
  },
  capacity([budget, jobs]: [number, Span[]]) {
    let best: number[] = [],
      value = 0,
      cost = 0;
    function visit(path: number[], v: number, c: number) {
      if (v > value || (v === value && c < cost)) {
        best = path;
        value = v;
        cost = c;
      }
      for (let i = (path.at(-1) ?? -1) + 1; i < jobs.length; i++) {
        const [price, gain] = jobs[i]!;
        if (c + price <= budget) visit([...path, i], v + gain, c + price);
      }
    }
    visit([], 0, 0);
    return best;
  },
};

test.runIf(process.platform === "darwin")("executor canaries pass before replay", () =>
  isolationCheck(),
);

test.runIf(process.platform === "darwin").each(standard)(
  "offline grader rejects an incorrect answer and accepts a working one: $id",
  (task) => {
    const trace = traces.find((t) => t.id === task.id);
    const impl = Object.entries(solutions).find(([id]) => id === task.id)?.[1];
    const source = impl?.toString().replace(/^[^(]+/, "export function solve");
    if (!trace) expect(source).toBeDefined();
    for (const valid of [true, false]) {
      const w = workspace(task);
      try {
        const files = trace
          ? { "output.json": JSON.stringify(valid ? trace.expected : []) }
          : {
              "solution.ts": valid ? source : "export function solve(){return null;}",
            };
        const { observation } = observe(
          w,
          task,
          JSON.stringify({ answer: "example", files }),
          w.capture(),
        );
        expect(observation.valid, observation.problem).toBe(true);
        if (valid && !trace)
          expect(observation.actual).toStrictEqual(
            problems.find((p) => p.id === task.id)!.examples.map((e) => e[1]),
          );
        expect(grade(w.dir, observation, task).grade).toBe(valid ? "passed" : "failed");
      } finally {
        w.cleanup();
      }
    }
  },
  15000,
);
