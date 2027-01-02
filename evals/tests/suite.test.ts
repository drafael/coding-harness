import { legacyRevision } from "../src/catalog.js";
import { expect, test } from "vitest";
import { testFixture } from "./fixtures.js";
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { probe, promptFor, tasks } from "../src/cases.js";
import { attempt, preflight } from "../src/runner.js";
import { matrix } from "../src/planning.js";
import { empty, model, options, verification, type Trial, type Result } from "../src/model.js";
import { stream } from "../src/client-events.js";
import { loadRun } from "../src/evidence.js";
import { rows } from "../src/analysis.js";
import { summarize, pairs } from "../src/statistics.js";
import { review } from "../src/report.js";

const base: Trial = {
  task: "config",
  repeat: 1,
  harness: "pi",
  provider: "openai-codex",
  model: "gpt-6-luna",
  effort: "high",
  profile: "controlled",
  id: randomUUID(),
};
const r: Result = {
  ...base,
  category: "Debugging",
  grade: "passed",
  changed: [],
  checks: [],
  started: true,
  observed: { ...empty(), status: "completed", ms: 100, cost: 1 },
};
test("exact models, effort and duplicate checks", () => {
  for (const id of ["gpt-5", "gpt-6*", "gpt-60", "gpt-6-latest", "luna", "openai/gpt-6-luna"])
    expect(() => model.parse(id)).toThrow();
  const o = options.parse({
    model: ["gpt-6-luna", "gpt-6.2-sol"],
    harness: ["pi", "codex"],
    profile: "controlled",
    suite: "smoke",
    repeat: 1,
    effort: ["high"],
    seconds: 60,
  });
  const capabilities = {
    version: "test",
    models: { "gpt-6-luna": ["high"], "gpt-6.2-sol": ["high"] },
    authFile: false,
  };
  const hosts = {
    pi: { ...capabilities, provider: "openai-codex" },
    codex: { ...capabilities, provider: "openai" },
  } as const;
  expect(matrix(o, hosts).trials).toHaveLength(32);
  expect(matrix({ ...o, effort: ["xhigh"] }, hosts).excluded).toHaveLength(4);
  expect(() => matrix({ ...o, harness: ["pi", "pi"] }, hosts)).toThrow("Duplicate");
  expect(() => options.parse({ ...o, effort: ["ultra"] })).toThrow();
});
test("one shuffled matrix shares high controls without adding profiles at other efforts", () => {
  const plan = options.parse({
    model: [base.model, "gpt-6.2-sol"],
    harness: ["pi"],
    effort: ["medium", "high", "xhigh"],
    profile: ["controlled", "agents", "skills", "combined"],
    instructionsAt: "high",
    suite: "upstream",
    turns: 16,
    seconds: 300,
    repeat: 1,
  });
  const hosts = {
    pi: {
      version: "fixture",
      provider: base.provider,
      models: { [base.model]: null, "gpt-6.2-sol": null },
      authFile: false,
    },
  };
  const { trials, excluded } = matrix(plan, hosts);
  expect(excluded).toEqual([]);
  expect(trials).toHaveLength(144);
  const slots = Map.groupBy(trials, (t) => [t.model, t.task, t.repeat].join(":"));
  expect(slots.size).toBe(24);
  for (const group of slots.values()) {
    expect(group.map((t) => t.effort + ":" + t.profile).sort()).toEqual([
      "high:agents",
      "high:combined",
      "high:controlled",
      "high:skills",
      "medium:controlled",
      "xhigh:controlled",
    ]);
  }
  expect(matrix({ ...plan, instructionsAt: undefined }, hosts).trials).toHaveLength(288);
  expect(() => matrix({ ...plan, profile: ["agents", "agents"] }, hosts)).toThrow(/Duplicate/);
  expect(() => matrix({ ...plan, profile: ["agents", "skills"] }, hosts)).toThrow(
    /instructions-at/,
  );
  expect(() => matrix({ ...plan, effort: ["medium"] }, hosts)).toThrow(/instructions-at/);
  expect(() =>
    matrix({ ...plan, suite: "smoke", turns: undefined, harness: ["codex"] }, hosts),
  ).toThrow(/pi/);
});
test("only selected guidance precedes an identical task, including legacy personal profiles", async () => {
  const agents = readFileSync("../AGENTS.md", "utf8");
  const ts =
    "\nTypeScript project guidance:\n" +
    readFileSync("../skills/typescript-coder/SKILL.md", "utf8");
  const debug = "\nDebugging guidance:\n" + readFileSync("../skills/debug-error/SKILL.md", "utf8");
  const task = tasks.find((t) => t.id === base.task)!;
  const cases: [Trial["profile"], string, Trial["harness"]][] = [
    ["controlled", "", "pi"],
    ["agents", agents, "pi"],
    ["skills", ts + debug, "pi"],
    ["combined", agents + ts + debug, "pi"],
    ["typescript-coder", ts, "pi"],
    ["debug-error", debug, "pi"],
    ["personal", agents + ts, "pi"],
    ["personal", agents, "codex"],
  ];
  for (const [profile, prefix, harness] of cases) {
    let sent = "";
    await attempt(
      { ...base, harness, profile },
      tmpdir(),
      1,
      new AbortController().signal,
      async (_t, _w, prompt) => {
        sent = prompt;
        return empty();
      },
    );
    expect(sent).toBe(prefix + "\n" + promptFor(task));
  }
});
test("unconfirmed, fallback and confirmed are distinct", () => {
  expect(verification(r)).toBe("unconfirmed");
  expect(verification({ ...r, observed: { ...r.observed, model: "other" } })).toBe("mismatch");
  expect(
    verification({
      ...r,
      observed: {
        ...r.observed,
        model: r.model,
        provider: r.provider,
        effort: r.effort,
      },
    }),
  ).toBe("confirmed");
});
test("counts pending, failed and incomplete trials without inventing cost or changing raw grades", () => {
  const pending = { ...r, id: randomUUID(), grade: "pending" as const };
  const failed = { ...r, id: randomUUID(), grade: "failed" as const };
  const incomplete = {
    ...r,
    id: randomUUID(),
    observed: { ...empty(), status: "timeout" as const },
  };
  const reviews = {
    [pending.id]: {
      decision: "pass" as const,
      scores: [4, 3, 4, null, 3],
      notes: "",
    },
  };
  expect(summarize(rows([r, failed, pending, incomplete], {}))[0]).toMatchObject({
    passed: 1,
    graded: 2,
    excluded: 2,
    started: 4,
    completed: 3,
    estimate: null,
  });
  expect(summarize(rows([r, failed, pending], reviews))[0]).toMatchObject({
    passed: 2,
    estimate: 1.5,
    rated: 1,
    quality: 3.5,
  });
  expect(summarize(rows([failed], {}))[0]?.estimate).toBeNull();
  expect(pending.grade).toBe("pending");
  expect(review(rows([pending], reviews))).not.toContain("gpt-6-luna");
});
test.each(["smoke", "probe"] as const)(
  "%s checks recorded trials even with the original shared fixture digest",
  (suite) => {
    const folder = mkdtempSync(join(tmpdir(), "evidence-"));
    const t = { ...base, task: suite === "smoke" ? base.task : probe.id };
    const entry = { ...r, ...t };
    const manifest = {
      id: randomUUID(),
      options: {
        suite,
        harness: [t.harness],
        model: [t.model],
        effort: [t.effort],
        profile: t.profile,
        repeat: 1,
        seconds: 30,
      },
      trials: [t],
      excluded: [],
      snapshot: { revision: legacyRevision([probe, ...tasks]) },
    };
    const save = (...records: Result[]) => {
      writeFileSync(join(folder, "manifest.json"), JSON.stringify(manifest));
      writeFileSync(
        join(folder, "results.jsonl"),
        records.map((x) => JSON.stringify(x)).join("\n"),
      );
    };
    try {
      writeFileSync(join(folder, "ratings.json"), "{}");
      save(entry);
      expect(loadRun(folder).results).toEqual([entry]);
      save({ ...entry, started: false });
      expect(() => loadRun(folder)).toThrow(/must have started/);
      save({ ...entry, observed: { ...entry.observed, status: "timeout" } });
      expect(() => loadRun(folder)).toThrow(/completed trials/);
      save({ ...entry, behavior: { passed: 5, total: 4 } });
      expect(() => loadRun(folder)).toThrow(/exceed total/);
      manifest.trials[0] = { ...t, turns: 8 };
      save({ ...entry, turns: 8 });
      expect(() => loadRun(folder)).toThrow(/options/);
      manifest.trials[0] = t;
      save(entry, entry);
      expect(() => loadRun(folder)).toThrow(/Duplicate/);
      save({ ...entry, id: randomUUID() });
      expect(() => loadRun(folder)).toThrow(/unplanned/);
      save({ ...entry, repeat: 2 });
      expect(() => loadRun(folder)).toThrow(/unplanned/);

      manifest.snapshot.revision = legacyRevision(suite === "smoke" ? tasks : [probe]);
      save();
      expect(loadRun(folder).results).toEqual([]);
      save(entry, entry);
      expect(() => loadRun(folder)).toThrow(/Duplicate/);
      manifest.trials.push({ ...t, id: randomUUID() });
      save(entry);
      expect(() => loadRun(folder)).toThrow(/Duplicate planned trial/);
      manifest.trials.pop();
      manifest.snapshot.revision = "unknown";
      save(entry);
      expect(() => loadRun(folder)).toThrow(/revision changed/);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  },
);

test("pair only confirmed observations with the same task and repetition", () => {
  const left = {
    ...r,
    observed: {
      ...r.observed,
      model: r.model,
      effort: r.effort,
      provider: r.provider,
    },
  };
  const right = {
    ...left,
    model: "gpt-6.2-sol",
    observed: { ...left.observed, model: "gpt-6.2-sol" },
  };
  expect(pairs(rows([left, right], {}))[0]).toMatchObject({
    matched: 1,
    delta: 0,
    interval: null,
  });
  const agents = { ...left, profile: "agents" as const };
  expect(summarize(rows([agents, left], {}))).toHaveLength(2);
  expect(pairs(rows([agents, left], {}))).toHaveLength(1);
  expect(pairs(rows([agents, left, left], {}))).toEqual([]);
  expect(pairs(rows([agents, right], {}))).toEqual([]);
  expect(pairs(rows([r, right], {}))).toEqual([]);
  expect(pairs(rows([left, { ...right, repeat: 2 }], {}))).toEqual([]);
  expect(
    pairs(
      rows(
        [left, right, { ...left, task: "page" }, { ...right, task: "page", grade: "failed" }],
        {},
      ),
    )[0]?.interval,
  ).toEqual([0, 1]);
});

function replay(t: Trial, text: string, stopReason = "stop") {
  const s = stream(t.harness);
  const events =
    t.harness === "pi"
      ? [
          {
            type: "message_end",
            message: {
              role: "assistant",
              stopReason,
              model: t.model,
              provider: t.provider,
              content: [
                { type: "thinking", thinking: "private" },
                { type: "text", text },
              ],
            },
          },
          { type: "agent_end" },
        ]
      : [
          {
            type: "item.completed",
            item: {
              type: "error",
              message: "Failed to read global AGENTS.md instructions",
            },
          },
          { type: "item.completed", item: { type: "agent_message", text } },
          {
            type: "turn.completed",
            usage: { input_tokens: 12, output_tokens: 21 },
          },
        ];
  for (const e of events) s.line(JSON.stringify(e), 50);
  return s.finish(0, 100);
}
test("event integrity: ignore reasoning and reject malformed or incomplete streams", () => {
  for (const h of ["pi", "codex"] as const) {
    const parser = stream(h);
    expect(parser.finish(0, 1).status).toBe("infrastructure-error");
    parser.line("not JSON", 1);
    expect(parser.finish(0, 1).detail).toContain("Invalid");
    const sample = replay({ ...base, harness: h }, "visible");
    expect(sample.status).toBe("completed");
    expect(JSON.stringify(sample)).not.toContain("private");
  }
});
const codexAnswer = { type: "item.completed", item: { type: "agent_message", text: "OK" } };
const codexStart = { type: "turn.started" };
const codexEnd = { type: "turn.completed" };

test.each([
  { name: "answer after completion", events: [codexEnd, codexAnswer] },
  { name: "unfinished second turn", events: [codexAnswer, codexEnd, codexStart] },
  { name: "empty second turn", events: [codexAnswer, codexEnd, codexStart, codexEnd] },
  { name: "duplicate completion", events: [codexAnswer, codexEnd, codexEnd] },
])("Codex cannot borrow a terminal event: $name", ({ events }) => {
  const parser = stream("codex");
  for (const event of events) parser.line(JSON.stringify(event), 1);
  expect(parser.finish(0, 2).status).toBe("infrastructure-error");
});

test("a truncated Pi response is not graded even when the text satisfies the probe", async () => {
  const t = { ...base, task: "probe" };
  const folder = mkdtempSync(join(tmpdir(), "probe-"));
  try {
    const result = await attempt(t, folder, 1, new AbortController().signal, async () =>
      replay(t, "OK", "length"),
    );

    expect(result.observed.status).toBe("infrastructure-error");
    expect(result.observed.answer).toBe("OK");
    expect(result.grade).toBe("inconclusive");
    expect(existsSync(join(folder, t.id + ".json"))).toBe(false);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("Pi keeps recovered errors visible without discarding the final message", () => {
  const events = stream("pi");
  const event = (stopReason: string) =>
    events.line(
      JSON.stringify({
        type: "message_end",
        message: {
          role: "assistant",
          stopReason,
          content: [{ type: "text", text: "OK" }],
        },
      }),
      10,
    );
  event("error");
  events.line('{"type":"agent_end"}', 11);
  expect(events.finish(0, 11).status).toBe("infrastructure-error");
  event("stop");
  events.line('{"type":"agent_end"}', 13);
  expect(events.finish(0, 13)).toMatchObject({
    status: "completed",
    answer: "OK",
    detail: expect.stringContaining("Recovered"),
  });
});

const good: Record<string, Record<string, string>> = {
  config: { "active.json": '{"limit":20,"sort":"asc"}' },
  preserve: { "settings.ini": "limit=20\nretries=0\nheader=on\n" },
  "red-green": {
    "price.ts": testFixture("smoke/good/price.ts"),
    "test.json": '[{"cents":5,"qty":0,"expected":0}]',
  },
  page: {
    "page.ts": testFixture("smoke/good/page.ts"),
  },
  validate: {
    "validate.ts": testFixture("smoke/good/validate.ts"),
  },
};
const bad: typeof good = {
  config: { "defaults.json": '{"limit":20}' },
  preserve: { "settings.ini": "limit=10\nretries=0\n" },
  "red-green": { ...good["red-green"], "test.json": "[]" },
  page: { "page.ts": testFixture("smoke/bad/page.ts") },
  validate: { "validate.ts": testFixture("smoke/bad/validate.ts") },
};
test.runIf(process.platform === "darwin")(
  "offline end-to-end replay, known good and bad submissions and cleanup",
  async () => {
    const folder = mkdtempSync(join(tmpdir(), "replay-"));
    try {
      preflight([]);
      for (const [index, task] of tasks.entries()) {
        for (const ok of task.human ? [true] : [true, false]) {
          const t: Trial = {
            ...base,
            task: task.id,
            id: randomUUID(),
            harness: index % 2 ? "pi" : "codex",
          };
          const text = task.human
            ? "For review"
            : JSON.stringify({
                answer: "answer",
                files: (ok ? good : bad)[task.id],
              });
          let tmp = "";
          const result = await attempt(
            t,
            folder,
            10,
            new AbortController().signal,
            async (trial, w) => {
              tmp = w.dir;
              return replay(trial, text);
            },
          );
          expect(result.grade, [task.id, result.checks].join(" ")).toBe(
            task.human ? "pending" : ok ? "passed" : "failed",
          );
          expect(existsSync(tmp)).toBe(false);
          expect(readFileSync(join(folder, t.id + ".json"), "utf8")).toContain("observation");
        }
      }
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  },
  30000,
);
