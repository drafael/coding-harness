import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
  fixturesFor,
  gradingRevision,
  selectedProfiles,
  suites,
  validateDimensions,
} from "./catalog.js";
import {
  providerFor,
  digest,
  options,
  ratings,
  result,
  trial,
  trialSlot,
  type Trial,
  type Options,
} from "./model.js";

const benchmark = z.strictObject({
  tasks: z.hash("sha256"),
  grading: z.hash("sha256"),
  prompts: z.record(z.string(), z.string().min(1)),
});

function validatePlan(config: Options, trials: Trial[]) {
  validateDimensions(config);
  const profiles = selectedProfiles(config);
  for (const t of trials) {
    if (
      !config.harness.includes(t.harness) ||
      !config.model.includes(t.model) ||
      !config.effort.includes(t.effort) ||
      !profiles.includes(t.profile) ||
      t.provider !== providerFor(t.harness) ||
      t.repeat > config.repeat ||
      t.turns !== config.turns ||
      (config.instructionsAt && t.effort !== config.instructionsAt && t.profile !== "controlled")
    )
      throw Error("Planned trial contradicts options: " + t.id);
  }
}

function matchesBenchmark(
  suite: Options["suite"],
  saved: z.infer<typeof benchmark>,
  revision: string,
) {
  const tasks = suites[suite];
  return (
    digest(JSON.stringify(saved)) === revision &&
    digest(JSON.stringify(tasks)) === saved.tasks &&
    gradingRevision(suite) === saved.grading &&
    Object.keys(saved.prompts).length === tasks.length &&
    tasks.every((task) => Object.hasOwn(saved.prompts, task.id))
  );
}

export function loadRun(folder: string, importPath?: string) {
  const read = (file: string) => readFileSync(join(folder, file), "utf8");
  const manifest = z
    .object({
      id: z.uuid(),
      trials: z.array(trial),
      options,
      snapshot: z.object({ revision: z.string(), benchmark: benchmark.optional() }),
      excluded: z.array(z.string()),
    })
    .parse(JSON.parse(read("manifest.json")));
  const results = read("results.jsonl")
    .split("\n")
    .filter(Boolean)
    .map((l) => result.parse(JSON.parse(l)));
  const suite = manifest.options.suite;
  validatePlan(manifest.options, manifest.trials);
  const { benchmark: saved, revision } = manifest.snapshot;
  const fixtures = saved
    ? matchesBenchmark(suite, saved, revision)
      ? suites[suite]
      : undefined
    : fixturesFor(manifest.options, revision);
  if (!fixtures || manifest.trials.some((t) => !fixtures.some((f) => f.id === t.task)))
    throw Error(
      suite[0]!.toUpperCase() +
        suite.slice(1) +
        " suite revision changed. Rebuild with the original fixtures.",
    );

  const planned = new Map(manifest.trials.map((t) => [t.id, trialSlot(t)]));
  if (planned.size !== manifest.trials.length || new Set(planned.values()).size !== planned.size)
    throw Error("Duplicate planned trial");
  // Partial runs are valid. Each recorded result must consume exactly one planned slot.
  for (const r of results) {
    if (planned.get(r.id) !== trialSlot(r)) throw Error("Duplicate or unplanned trial");
    planned.delete(r.id);
  }
  const reviews = ratings.parse(
    JSON.parse(importPath ? readFileSync(importPath, "utf8") : read("ratings.json")),
  );
  if (Object.keys(reviews).some((id) => !results.some((r) => r.id === id)))
    throw Error("Ratings do not belong to this run");
  const note = existsSync(join(folder, "run-note.txt")) ? read("run-note.txt") : "";
  return { manifest, results, reviews, note, fixtures };
}
