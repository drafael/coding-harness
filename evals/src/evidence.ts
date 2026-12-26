import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { fixturesFor } from "./catalog.js";
import { options, ratings, result, trial, trialSlot } from "./model.js";

export function loadRun(folder: string, importPath?: string) {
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
  const fixtures = fixturesFor(manifest.options, manifest.snapshot.revision);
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
  return { manifest, results, reviews, note };
}
