import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { Task } from "./cases.js";
import type { Evidence, Result, Options } from "./model.js";

function runGrader(dir: string, observation: Evidence, titles: string[], suite?: Options["suite"]) {
  const path = join(dir, "observation.json");
  const output = join(dir, "checks.json");
  writeFileSync(path, JSON.stringify(observation), { flag: "wx" });
  const grader = spawnSync(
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
        SUITE: suite,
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
    .parse(JSON.parse(readFileSync(output, "utf8"))).testResults[0].assertionResults;
  if (tests.some((t, i) => t.title !== titles[i])) throw Error("Missing required check");
  const failed = tests.some((t) => t.status === "failed");
  if (grader.status !== (failed ? 1 : 0)) throw Error("Grader execution failed");
  return { tests, failed };
}

export function grade(
  dir: string,
  observation: Evidence,
  task: Task,
  suite?: Options["suite"],
): Pick<Result, "grade" | "checks" | "behavior"> {
  const titles = ["submission and scope"];
  if (task.checks) {
    if (task.kind !== "trace") titles.push("strict TypeScript");
    for (const check of task.checks) titles.push("behavior: " + check.name);
  } else titles.push("contract: " + task.id);
  const { tests, failed } = runGrader(dir, observation, titles, suite);
  const checks = tests.map(({ status, title }) => `${status} · ${title}`);
  if (observation.problem) checks.push(observation.problem);
  const grade = failed ? "failed" : task.human ? "pending" : "passed";
  if (!task.checks) return { grade, checks };
  // Required titles and their order were verified before counting scenarios.
  const total = task.checks.length;
  const passed = tests
    .slice(tests.length - total)
    .filter((test) => test.status === "passed").length;
  return { grade, behavior: { passed, total }, checks };
}
