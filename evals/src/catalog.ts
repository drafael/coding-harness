import { readFileSync } from "node:fs";
import { join } from "node:path";
import { digest, type Harness, type Options, type Trial } from "./model.js";
import { probe, tasks, promptFor, type Task } from "./cases.js";
import { problems } from "./problems.js";
import { standard } from "./standard.js";
import { advancedTasks } from "./advanced.js";
import { autonomousTasks, pilotTasks } from "./autonomous.js";
import { upstream, upstreamPilot } from "./upstream.js";
import { historical } from "./historical.js";

export const suites = {
  probe: [probe],
  smoke: tasks,
  standard,
  get advanced() {
    return advancedTasks();
  },
  get autonomous() {
    return autonomousTasks();
  },
  historical,
  upstream,
};

export function usesTools(suite?: Options["suite"]) {
  return suite === "autonomous" || suite === "historical" || suite === "upstream";
}

export function allTasks() {
  return [...Object.values(suites).flat(), ...pilotTasks()];
}

export function taskFor(id: string, fixtures: Task[] = allTasks()): Task {
  const task = fixtures.find((t) => t.id === id);
  if (!task) throw Error("Unknown task: " + id);
  return task;
}

export function validateDimensions(config: Options) {
  for (const list of [config.model, config.harness, config.effort])
    if (new Set<string>(list).size !== list.length) throw Error("Duplicate dimension");
  if (usesTools(config.suite)) {
    if (config.harness.some((h) => h !== "pi") || !config.turns)
      throw Error("Autonomous trials require --harness pi and --turns N");
  } else if (config.turns !== undefined)
    throw Error("--turns applies only to autonomous, historical and upstream suites");
}

export function gradingRevision(suite: Options["suite"]) {
  return digest(
    JSON.stringify({
      grader: readFileSync("grader/acceptance.test.ts", "utf8"),
      scenarios: suites[suite].map((task) => task.checks),
      // The public description of a standard task deliberately omits its vectors.
      vectors: suite === "standard" ? problems.map((p) => p.examples) : undefined,
    }),
  );
}

export function benchmarkFor(config: Options) {
  const tasks = suites[config.suite];
  const prompts = Object.fromEntries(tasks.map((task) => [task.id, promptFor(task, config.turns)]));
  const benchmark = {
    tasks: digest(JSON.stringify(tasks)),
    grading: gradingRevision(config.suite),
    prompts,
  };
  return { revision: digest(JSON.stringify(benchmark)), benchmark };
}

// Only old manifests use this representation. Keep property order and all
// original bytes, including any similarly named fields in expected answers.
export function legacyRevision(tasks: Task[]) {
  const original = tasks.map(({ kind: _kind, ...task }) => {
    if (!task.checks) return task;
    return { ...task, checks: task.checks.map(({ role: _role, ...check }) => check) };
  });
  return digest(JSON.stringify(original));
}

// The earliest probe and smoke runs hashed both suites together. Only the
// requested suite contributes valid task IDs, even for those manifests.
export function fixturesFor({ suite, profile }: Options, revision: string) {
  const matches = (fixtures: Task[]) => revision === legacyRevision(fixtures);
  if (suite === "autonomous" && matches(pilotTasks())) return pilotTasks();
  // A pilot cache need not contain the later source packs.
  if (suite === "upstream" && matches(upstreamPilot)) return upstreamPilot;
  if (matches(suites[suite])) return suites[suite];
  if (
    (suite === "probe" || suite === "smoke") &&
    !Array.isArray(profile) &&
    matches([probe, ...tasks])
  )
    return suites[suite];
  return undefined;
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
