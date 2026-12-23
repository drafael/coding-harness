import {
  appendFileSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  readdirSync,
} from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { z } from "zod";
import { checkClient, inspect, runClient } from "./adapters.js";
import { probe, tasks, promptFor, type Task } from "./cases.js";
import {
  digest,
  empty,
  options,
  root,
  shuffle,
  trial,
  redact,
  type Harness,
  type Options,
  type Result,
  type Trial,
} from "./model.js";
import {
  workspace,
  observe,
  isolationCheck,
  verifyHistory,
  repositoryTool,
  type Evidence,
} from "./workspace.js";

import { standard } from "./standard.js";
import { advanced } from "./advanced.js";
import { autonomous, autonomousPilot, pilotFor } from "./autonomous.js";
import { upstream } from "./upstream.js";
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
function usesTools(suite?: Options["suite"]) {
  return (
    suite === "autonomous" || suite === "historical" || suite === "upstream"
  );
}
export const all = [...Object.values(suites).flat(), ...autonomousPilot];
// Explicit text only: never enable discovery, plugins, extra tools or file access.
export function instructionFiles(p: Trial["profile"], h: Harness) {
  const files: string[] = [];
  if (p === "agents" || p === "combined" || p === "personal")
    files.push("AGENTS.md");
  if (
    p === "typescript-coder" ||
    p === "skills" ||
    p === "combined" ||
    (p === "personal" && h === "pi")
  )
    files.push("skills/typescript-coder/SKILL.md");
  if (p === "debug-error" || p === "skills" || p === "combined")
    files.push("skills/debug-error/SKILL.md");
  return files;
}
function instructions(p: Trial["profile"], h: Harness) {
  return instructionFiles(p, h)
    .map((file) => {
      const header =
        file === "AGENTS.md"
          ? ""
          : file === "skills/typescript-coder/SKILL.md"
            ? "\nTypeScript project guidance:\n"
            : "\nDebugging guidance:\n";
      return header + readFileSync(join("..", file), "utf8");
    })
    .join("");
}
function profiles(o: Options) {
  const list = Array.isArray(o.profile) ? o.profile : [o.profile];
  if (new Set(list).size !== list.length) throw Error("Duplicate profile");
  if (
    o.harness.includes("codex") &&
    (list.length > 1 || !["controlled", "personal"].includes(list[0]!))
  )
    throw Error("Instruction comparisons require --harness pi");
  if (
    o.instructionsAt &&
    (!o.effort.includes(o.instructionsAt) ||
      list.length < 2 ||
      !list.includes("controlled"))
  )
    throw Error(
      "--instructions-at requires a planned effort and multiple profiles including controlled",
    );
  return list;
}
type Info = ReturnType<typeof inspect>;
export function matrix(o: Options, hosts: Partial<Record<Harness, Info>>) {
  for (const list of [o.model, o.harness, o.effort])
    if (new Set<string>(list).size !== list.length)
      throw Error("Duplicate dimension");
  if (usesTools(o.suite)) {
    if (o.harness.some((h) => h !== "pi") || !o.turns)
      throw Error("Autonomous trials require --harness pi and --turns N");
  } else if (o.turns !== undefined)
    throw Error(
      "--turns applies only to autonomous, historical and upstream suites",
    );
  const selected = suites[o.suite];
  const contexts = profiles(o);
  const trials: Trial[] = [];
  const excluded: string[] = [];
  for (const h of o.harness) {
    const host = hosts[h];
    for (const m of o.model)
      for (const level of o.effort) {
        const levels = host?.models[m];
        if (
          !host ||
          levels === undefined ||
          (levels !== null && !levels.includes(level))
        ) {
          excluded.push([h, m, level, "not advertised locally"].join(" "));
          continue;
        }
        for (const profile of contexts) {
          if (
            o.instructionsAt &&
            level !== o.instructionsAt &&
            profile !== "controlled"
          )
            continue;
          for (let i = 1; i <= o.repeat; i++)
            for (const task of selected)
              trials.push({
                id: randomUUID(),
                task: task.id,
                ...(o.turns ? { turns: o.turns } : {}),
                harness: h,
                provider: host.provider,
                model: m,
                effort: level,
                profile,
                repeat: i,
              });
        }
      }
  }
  return { trials: shuffle(trials), excluded };
}

function inputs(o: Options) {
  const hosts: Partial<Record<Harness, Info>> = {};
  const context: Record<string, { files: string[]; sha256: string }> = {};
  const contexts = profiles(o);
  for (const h of o.harness) {
    hosts[h] = inspect(h, usesTools(o.suite));
    for (const p of contexts)
      context[h + ":" + p] = {
        files: instructionFiles(p, h),
        sha256: digest(instructions(p, h)),
      };
  }
  const sources = [
    "package-lock.json",
    "grader/acceptance.test.ts",
    ...readdirSync("dist")
      .filter((f) => f.endsWith(".js"))
      .sort()
      .map((f) => "dist/" + f),
  ];
  return {
    hosts,
    context,
    node: process.version,
    revision: digest(JSON.stringify(suites[o.suite])),
    ...(o.suite === "historical" || o.suite === "upstream"
      ? { sources: suites[o.suite].map((t) => ({ id: t.id, ...t.history })) }
      : {}),
    build: digest(JSON.stringify(sources.map((f) => readFileSync(f, "utf8")))),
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
export function plan(o: Options) {
  const snapshot = inputs(o);
  const value = {
    id: randomUUID(),
    options: o,
    snapshot,
    ...matrix(o, snapshot.hosts),
  };
  if (!value.trials.length)
    throw Error("No eligible trials: " + value.excluded.join("; "));
  const folder = join(root, "plans");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const path = join(folder, value.id + ".json");
  const json = JSON.stringify(value, null, 2) + "\n";
  writeFileSync(path, json, { flag: "wx", mode: 0o600 });
  return {
    path,
    approval: digest(json),
    trials: value.trials.length,
    distinctTasks: suites[o.suite].length,
    automaticTasks: suites[o.suite].filter((t) => !t.human).length,
    excluded: value.excluded,
    limits: o,
    instructions: snapshot.context,
    pricing:
      "Unknown. Local catalogs do not verify account access, effort or billing.",
  };
}

export function approve(path: string, approval: string) {
  const raw = readFileSync(path, "utf8");
  if (digest(raw) !== approval)
    throw Error("Approval must match the exact reviewed plan SHA-256");
  const p = schema.parse(JSON.parse(raw));
  const snapshot = inputs(p.options);
  if (JSON.stringify(snapshot) !== JSON.stringify(p.snapshot))
    throw Error("Inputs changed. Replan before running.");
  const keys = (ts: Trial[]) =>
    ts
      .map((t) =>
        JSON.stringify([
          t.harness,
          t.model,
          t.effort,
          t.provider,
          t.profile,
          t.task,
          t.repeat,
          t.turns,
        ]),
      )
      .sort();
  const expected = matrix(p.options, snapshot.hosts);
  if (
    JSON.stringify(keys(expected.trials)) !== JSON.stringify(keys(p.trials)) ||
    new Set(p.trials.map((t) => t.id)).size !== p.trials.length
  )
    throw Error("Trial list does not match options");
  return { ...p, snapshot };
}

export function preflight(hosts: Harness[], suite?: Options["suite"]) {
  isolationCheck(suite === "advanced" || usesTools(suite));
  if (suite === "historical" || suite === "upstream")
    verifyHistory(suites[suite]);
  for (const h of hosts) {
    const task = suite && usesTools(suite) ? suites[suite][0]! : probe;
    const w = workspace(task);
    try {
      checkClient(
        {
          harness: h,
          provider: h === "pi" ? "openai-codex" : "openai",
          effort: "high",
          task: task.id,
          ...(task.autonomous ? { turns: 1 } : {}),
          model: "gpt-6-luna",
          profile: "controlled",
          repeat: 1,
          id: randomUUID(),
        },
        w,
      );
      if (
        suite === "autonomous" &&
        repositoryTool(w, task.id, { name: "repo_test", args: {} }).action !==
          "test: failed"
      )
        throw Error("Expected the unchanged public reproduction to fail");
    } finally {
      w.cleanup();
    }
  }
}

export function grade(
  dir: string,
  observation: Evidence,
  task: Task,
): Pick<Result, "grade" | "checks" | "behavior"> {
  const pilot = pilotFor(task.id);
  const titles = [
    "submission and scope",
    ...(pilot
      ? [
          ...(!pilot.allowed.includes("output.json")
            ? ["strict TypeScript"]
            : []),
          ...pilot.checks.map((c) => "behavior: " + c.name),
        ]
      : ["contract: " + task.id]),
  ];
  const path = join(dir, "observation.json");
  const output = join(dir, "checks.json");
  writeFileSync(path, JSON.stringify(observation), { flag: "wx" });
  const p = spawnSync(
    process.execPath,
    [
      "node_modules/vitest/vitest.mjs",
      "run",
      "grader/acceptance.test.ts",
      "--reporter=json",
      "--outputFile",
      output,
    ],
    {
      env: {
        PATH: process.env.PATH,
        HOME: dir,
        OBSERVATION: path,
        NO_COLOR: "1",
      },
      timeout: 20000,
      encoding: "utf8",
    },
  );
  if (!existsSync(output)) throw Error("Missing grader output");
  const tests = z
    .object({
      numTotalTests: z.literal(titles.length),
      testResults: z.tuple([
        z.object({
          assertionResults: z
            .array(
              z.object({
                title: z.string(),
                status: z.enum(["passed", "failed"]),
              }),
            )
            .length(titles.length),
        }),
      ]),
    })
    .parse(JSON.parse(readFileSync(output, "utf8")))
    .testResults[0].assertionResults;
  if (tests.some((t, i) => t.title !== titles[i]))
    throw Error("Missing required check");
  const failed = tests.some((t) => t.status === "failed");
  if (p.status !== (failed ? 1 : 0)) throw Error("Grader execution failed");
  return {
    grade: failed ? "failed" : task.human ? "pending" : "passed",
    ...(pilot
      ? {
          behavior: {
            passed: tests.filter(
              (t) => t.title.startsWith("behavior: ") && t.status === "passed",
            ).length,
            total: pilot.checks.length,
          },
        }
      : {}),
    checks: [
      ...tests.map((t) => t.status + " · " + t.title),
      ...(observation.problem ? [observation.problem] : []),
    ],
  };
}

export async function attempt(
  t: Trial,
  folder: string,
  seconds: number,
  signal: AbortSignal,
  client = runClient,
  prefix = instructions(t.profile, t.harness),
): Promise<Result> {
  const task = all.find((c) => c.id === t.task)!;
  const r: Result = {
    ...t,
    category: task.category,
    observed: empty(),
    started: false,
    grade: "inconclusive",
    checks: [],
    changed: [],
  };
  const w = workspace(task);
  try {
    const before = w.capture();
    if (!!task.autonomous !== !!t.turns)
      throw Error("Trial mode does not match task");
    const prompt = prefix + "\n" + promptFor(task, t.turns);
    if (signal.aborted) {
      r.observed.status = "interrupted";
      return r;
    }
    r.started = true;
    r.observed = await client(t, w, prompt, seconds, signal);
    if (r.observed.status !== "completed") {
      if (task.autonomous) {
        const after = w.capture();
        r.changed = task.allowed.filter(
          (f) => before.files[f] !== after.files[f],
        );
        writeFileSync(
          join(folder, t.id + ".json"),
          JSON.stringify({ before, after }, null, 2),
          { flag: "wx" },
        );
      }
      return r;
    }
    const { changed, observation, after } = observe(
      w,
      task,
      r.observed.answer,
      before,
    );
    r.changed = changed;
    writeFileSync(
      join(folder, t.id + ".json"),
      JSON.stringify({ before, after, observation }, null, 2),
      { flag: "wx" },
    );
    Object.assign(r, grade(w.dir, observation, task));
  } catch (e) {
    r.checks.push(
      "Evaluation error: " +
        redact(e instanceof Error ? e.message : "unknown").slice(0, 250),
    );
  } finally {
    w.cleanup();
  }
  return r;
}

export async function executePlan(
  p: Plan,
  signal: AbortSignal,
  onUpdate: (folder: string) => void,
) {
  preflight(p.options.harness, p.options.suite);
  const folder = join(root, "runs", p.id);
  mkdirSync(join(root, "runs"), { recursive: true, mode: 0o700 });
  mkdirSync(folder, { mode: 0o700 });
  writeFileSync(join(folder, "manifest.json"), JSON.stringify(p, null, 2));
  writeFileSync(join(folder, "results.jsonl"), "");
  writeFileSync(join(folder, "ratings.json"), "{}");
  console.log("Run", p.id);
  const disabled = new Set<string>();
  try {
    for (const [i, t] of p.trials.entries()) {
      if (signal.aborted) break;
      const key = [t.harness, t.model, t.effort].join(" ");
      if (disabled.has(key)) continue;
      const prefix = instructions(t.profile, t.harness);
      if (
        digest(prefix) !==
        p.snapshot.context[t.harness + ":" + t.profile]?.sha256
      )
        throw Error(
          "Instructions changed. Stopped before sending the next prompt.",
        );
      const r = await attempt(
        t,
        folder,
        p.options.seconds,
        signal,
        runClient,
        prefix,
      );
      appendFileSync(join(folder, "results.jsonl"), JSON.stringify(r) + "\n");
      console.log(
        i + 1,
        key,
        t.profile,
        t.task,
        r.observed.status,
        r.grade,
        r.observed.ms,
        r.observed.detail,
      );
      if (
        r.observed.status === "unsupported" ||
        r.observed.status === "blocked"
      )
        disabled.add(key);
    }
  } finally {
    onUpdate(folder);
  }
}
