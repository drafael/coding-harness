import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { rows } from "../src/analysis.js";
import { benchmarkFor, suites } from "../src/catalog.js";
import { loadRun } from "../src/evidence.js";
import { digest, empty, type Options } from "../src/model.js";
import { problems } from "../src/problems.js";

const options: Options = {
  suite: "standard",
  harness: ["pi"],
  model: ["gpt-6-luna"],
  effort: ["high"],
  profile: "controlled",
  seconds: 50,
  repeat: 1,
};

test("hidden expectations change grading identity, not the public task or prompt", () => {
  const before = benchmarkFor(options);
  const example = problems[0]!.examples[0]!;
  const expected = example[1];
  try {
    example[1] = "changed";
    const after = benchmarkFor(options);
    expect(after.revision).not.toBe(before.revision);
    expect(after.benchmark.grading).not.toBe(before.benchmark.grading);
    expect(after.benchmark.tasks).toBe(before.benchmark.tasks);
    expect(after.benchmark.prompts).toEqual(before.benchmark.prompts);
  } finally {
    example[1] = expected;
  }
});

test("a newer prompt template cannot rewrite the saved question", () => {
  const folder = mkdtempSync(join(tmpdir(), "saved-prompt-"));
  const task = suites.standard[0]!;
  const snapshot = benchmarkFor(options);
  const trial = {
    task: task.id,
    id: randomUUID(),
    model: options.model[0],
    profile: "controlled",
    harness: "pi",
    provider: "openai-codex",
    effort: "high",
    repeat: 1,
  };
  const save = () =>
    writeFileSync(
      join(folder, "manifest.json"),
      JSON.stringify({ id: randomUUID(), options, trials: [trial], snapshot, excluded: [] }),
    );
  try {
    snapshot.benchmark.prompts[task.id] = "Original task without private guidance";
    snapshot.revision = digest(JSON.stringify(snapshot.benchmark));
    save();
    writeFileSync(join(folder, "ratings.json"), "{}");
    writeFileSync(
      join(folder, "results.jsonl"),
      JSON.stringify({
        ...trial,
        started: true,
        category: task.category,
        grade: "inconclusive",
        observed: empty(),
        checks: [],
        changed: [],
      }),
    );
    const { results, reviews, manifest, fixtures } = loadRun(folder);
    const [row] = rows(results, reviews, manifest.snapshot.benchmark?.prompts, fixtures);
    expect(row?.question).toBe("Original task without private guidance");
    snapshot.benchmark.prompts[task.id] = "Edited after planning";
    save();
    expect(() => loadRun(folder)).toThrow(/revision changed/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
