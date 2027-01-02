import { mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { inspect, prepareClient } from "./adapters.js";
import { checkedAssetRevision } from "./assets.js";
import {
  digest,
  options,
  root,
  shuffle,
  trial,
  trialSlot,
  type Harness,
  type Options,
  type Trial,
} from "./model.js";
import {
  instructionFiles,
  instructions,
  selectedProfiles,
  suites,
  usesTools,
  validateDimensions,
  benchmarkFor,
} from "./catalog.js";

type Hosts = Partial<Record<Harness, ReturnType<typeof inspect>>>;

export function matrix(
  config: Options,
  hosts: Partial<Record<Harness, Pick<ReturnType<typeof inspect>, "provider" | "models">>>,
) {
  validateDimensions(config);
  const profiles = selectedProfiles(config);
  const trials: Trial[] = [];
  const excluded: string[] = [];

  function addTrials(
    harness: Harness,
    provider: Trial["provider"],
    model: string,
    effort: Trial["effort"],
  ) {
    // The controlled arm is shared by the effort and instruction comparisons.
    const controlledOnly = config.instructionsAt && effort !== config.instructionsAt;
    const included = controlledOnly
      ? profiles.filter((profile) => profile === "controlled")
      : profiles;
    const budget = config.turns ? { turns: config.turns } : {};
    for (const profile of included) {
      for (let repeat = 1; repeat <= config.repeat; repeat++) {
        for (const task of suites[config.suite]) {
          trials.push({
            id: randomUUID(),
            task: task.id,
            ...budget,
            harness,
            provider,
            model,
            effort,
            profile,
            repeat,
          });
        }
      }
    }
  }

  for (const harness of config.harness) {
    const host = hosts[harness];
    for (const model of config.model) {
      const levels = host?.models[model];
      for (const effort of config.effort) {
        if (!host || levels === undefined || (levels !== null && !levels.includes(effort))) {
          excluded.push(`${harness} ${model} ${effort} not advertised locally`);
          continue;
        }
        addTrials(harness, host.provider, model, effort);
      }
    }
  }
  return { trials: shuffle(trials), excluded };
}

function buildInputs() {
  const sources = [
    "package-lock.json",
    "report.css",
    "grader/acceptance.test.ts",
    // Vitest imports the grader's TypeScript dependencies directly, not from dist.
    ...readdirSync("src")
      .filter((f) => f.endsWith(".ts"))
      .sort()
      .map((f) => "src/" + f),
    ...readdirSync("dist")
      .filter((f) => f.endsWith(".js"))
      .sort()
      .map((f) => "dist/" + f),
  ];
  const files = Object.fromEntries(sources.map((f) => [f, readFileSync(f, "utf8")]));
  const sha256 = digest(JSON.stringify({ files, assets: checkedAssetRevision() }));
  return { sha256, bridge: files["dist/pi-tools.js"] };
}

function inputs(config: Options) {
  const hosts: Hosts = {};
  const context: Record<string, { files: string[]; sha256: string }> = {};
  const profiles = selectedProfiles(config);
  for (const harness of config.harness) {
    hosts[harness] = inspect(harness, usesTools(config.suite));
    for (const profile of profiles) {
      context[`${harness}:${profile}`] = {
        files: instructionFiles(profile, harness),
        sha256: digest(instructions(profile, harness)),
      };
    }
  }
  return {
    hosts,
    context,
    node: process.version,
    ...benchmarkFor(config),
    ...(config.suite === "historical" || config.suite === "upstream"
      ? {
          sources: suites[config.suite].map((t) => ({
            id: t.id,
            ...t.history,
          })),
        }
      : {}),
    build: buildInputs().sha256,
  };
}
const schema = z.strictObject({
  options,
  trials: z.array(trial),
  excluded: z.array(z.string()),
  snapshot: z.unknown(),
  id: z.uuid(),
});
export type Plan = z.infer<typeof schema> & {
  snapshot: ReturnType<typeof inputs>;
};
export function plan(config: Options) {
  const snapshot = inputs(config);
  const value = {
    id: randomUUID(),
    options: config,
    snapshot,
    ...matrix(config, snapshot.hosts),
  };
  if (!value.trials.length) throw Error("No eligible trials: " + value.excluded.join("; "));
  const folder = join(root, "plans");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const path = join(folder, value.id + ".json");
  const json = JSON.stringify(value, null, 2) + "\n";
  writeFileSync(path, json, { flag: "wx", mode: 0o600 });
  return {
    path,
    approval: digest(json),
    trials: value.trials.length,
    distinctTasks: suites[config.suite].length,
    automaticTasks: suites[config.suite].filter((t) => !t.human).length,
    excluded: value.excluded,
    limits: config,
    instructions: snapshot.context,
    pricing: "Unknown. Local catalogs do not verify account access, effort or billing.",
  };
}

export function approve(path: string, approval: string) {
  const raw = readFileSync(path, "utf8");
  if (digest(raw) !== approval) throw Error("Approval must match the exact reviewed plan SHA-256");
  const p = schema.parse(JSON.parse(raw));
  const snapshot = inputs(p.options);
  if (JSON.stringify(snapshot) !== JSON.stringify(p.snapshot))
    throw Error("Inputs changed. Replan before running.");
  const keys = (ts: Trial[]) => ts.map(trialSlot).sort();
  const expected = matrix(p.options, snapshot.hosts);
  if (
    JSON.stringify(keys(expected.trials)) !== JSON.stringify(keys(p.trials)) ||
    new Set(p.trials.map((t) => t.id)).size !== p.trials.length
  )
    throw Error("Trial list does not match options");
  return { ...p, snapshot };
}

export function approvedInputs(plan: Plan, trial: Trial) {
  const prefix = instructions(trial.profile, trial.harness);
  if (digest(prefix) !== plan.snapshot.context[trial.harness + ":" + trial.profile]?.sha256)
    throw Error("Instructions changed. Stopped before sending the next prompt.");
  const build = buildInputs();
  if (build.sha256 !== plan.snapshot.build || (trial.turns && !build.bridge))
    throw Error("Build changed. Stopped before sending the next prompt.");
  const host = plan.snapshot.hosts[trial.harness];
  if (!host) throw Error("Missing approved CLI");
  const client = prepareClient(trial.harness, host.identity, build.bridge ?? "");
  const question = plan.snapshot.benchmark.prompts[trial.task];
  if (!question) throw new Error("Missing approved task prompt: " + trial.task);
  return { client, prompt: { prefix, question, suite: plan.options.suite } };
}
