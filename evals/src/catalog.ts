import { readFileSync } from "node:fs";
import { join } from "node:path";
import { digest, type Harness, type Options, type Trial } from "./model.js";
import { probe, tasks } from "./cases.js";
import { standard } from "./standard.js";
import { advanced } from "./advanced.js";
import { autonomous, autonomousPilot } from "./autonomous.js";
import { upstream, upstreamPilot } from "./upstream.js";
import { historical } from "./historical.js";

export const suites = {
  probe: [probe],
  smoke: tasks,
  standard,
  advanced,
  autonomous,
  historical,
  upstream,
};

export function usesTools(suite?: Options["suite"]) {
  return suite === "autonomous" || suite === "historical" || suite === "upstream";
}

export const all = [...Object.values(suites).flat(), ...autonomousPilot];

// The earliest probe and smoke runs hashed both suites together. Only the
// requested suite contributes valid task IDs, even for those manifests.
export function fixturesFor({ suite, profile }: Options, revision: string) {
  const matches = (fixtures: unknown) => revision === digest(JSON.stringify(fixtures));
  if (suite === "autonomous" && matches(autonomousPilot)) return autonomousPilot;
  if (suite === "upstream" && matches(upstreamPilot)) return upstreamPilot;
  if (
    (suite === "probe" || suite === "smoke") &&
    !Array.isArray(profile) &&
    matches([probe, ...tasks])
  )
    return suites[suite];
  return matches(suites[suite]) ? suites[suite] : undefined;
}

// Supply text explicitly without enabling discovery, plugins or extra tools.
const agents = "AGENTS.md";
const typescript = "skills/typescript-coder/SKILL.md";
const debugging = "skills/debug-error/SKILL.md";
const instructionHeaders = {
  [agents]: "",
  [typescript]: "\nTypeScript project guidance:\n",
  [debugging]: "\nDebugging guidance:\n",
};

export function instructionFiles(
  profile: Trial["profile"],
  harness: Harness,
): (keyof typeof instructionHeaders)[] {
  switch (profile) {
    case "controlled":
      return [];
    case "agents":
      return [agents];
    case "typescript-coder":
      return [typescript];
    case "debug-error":
      return [debugging];
    case "skills":
      return [typescript, debugging];
    case "combined":
      return [agents, typescript, debugging];
    case "personal":
      return harness === "pi" ? [agents, typescript] : [agents];
  }
}

export function instructions(profile: Trial["profile"], harness: Harness) {
  return instructionFiles(profile, harness)
    .map((file) => instructionHeaders[file] + readFileSync(join("..", file), "utf8"))
    .join("");
}

export function selectedProfiles(config: Options) {
  const list = Array.isArray(config.profile) ? config.profile : [config.profile];
  if (new Set(list).size !== list.length) throw Error("Duplicate profile");
  if (
    config.harness.includes("codex") &&
    (list.length > 1 || !["controlled", "personal"].includes(list[0]!))
  )
    throw Error("Instruction comparisons require --harness pi");
  if (
    config.instructionsAt &&
    (!config.effort.includes(config.instructionsAt) ||
      list.length < 2 ||
      !list.includes("controlled"))
  )
    throw Error(
      "--instructions-at requires a planned effort and multiple profiles including controlled",
    );
  return list;
}
