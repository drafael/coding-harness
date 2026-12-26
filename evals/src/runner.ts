import { appendFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { checkClient, type prepareClient } from "./adapters.js";
import { probe, promptFor } from "./cases.js";
import {
  providerFor,
  result as resultSchema,
  empty,
  root,
  redact,
  type Harness,
  type Options,
  type Result,
  type Trial,
} from "./model.js";
import { workspace, isolationCheck, type Workspace } from "./workspace.js";
import { observe } from "./observation.js";
import { verifyHistory, repositoryTool } from "./repository-tools.js";
import { grade } from "./grading.js";
import { approvedInputs, type Plan } from "./planning.js";
import { taskFor, instructions, suites } from "./catalog.js";

export function preflight(hosts: Harness[], suite?: Options["suite"]) {
  const fixtures = suite ? suites[suite] : [probe];
  isolationCheck(fixtures.find((task) => task.kind === "repair"));
  if (suite === "historical" || suite === "upstream") verifyHistory(suites[suite]);
  const task = fixtures.find((t) => t.autonomous) ?? probe;
  for (const h of hosts) {
    const w = workspace(task);
    try {
      checkClient(
        {
          harness: h,
          provider: providerFor(h),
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
        repositoryTool(w, task.id, { name: "repo_test", args: {} }).action !== "test: failed"
      )
        throw Error("Expected the unchanged public reproduction to fail");
    } finally {
      w.cleanup();
    }
  }
}

function evaluateSubmission(
  work: Workspace,
  before: ReturnType<Workspace["capture"]>,
  folder: string,
  result: Result,
  suite?: Options["suite"],
) {
  const { task } = work;
  // Keep the final tree even if the executor fails before it can return
  // observations. A partial closed-book response is never a submission.
  const completed = result.observed.status === "completed";
  if (!completed && !task.autonomous) return;
  let evaluation: ReturnType<typeof observe> | undefined;
  try {
    if (completed) evaluation = observe(work, task, result.observed.answer, before);
  } finally {
    const after = evaluation?.after ?? work.capture();
    result.changed =
      evaluation?.changed ??
      task.allowed.filter((file) => before.files[file] !== after.files[file]);
    const evidence = { before, after, observation: evaluation?.observation };
    writeFileSync(join(folder, result.id + ".json"), JSON.stringify(evidence, null, 2), {
      flag: "wx",
    });
  }
  if (evaluation) Object.assign(result, grade(work.dir, evaluation.observation, task, suite));
}

export async function attempt(
  trial: Trial,
  folder: string,
  seconds: number,
  signal: AbortSignal,
  client: ReturnType<typeof prepareClient>,
  approved?: { prefix: string; question: string; suite: Options["suite"] },
): Promise<Result> {
  const task = taskFor(trial.task, approved && suites[approved.suite]);
  const result: Result = {
    ...trial,
    category: task.category,
    observed: empty(),
    started: false,
    grade: "inconclusive",
    checks: [],
    changed: [],
  };
  const work = workspace(task);
  try {
    const before = work.capture();
    if (!!task.autonomous !== !!trial.turns) throw Error("Trial mode does not match task");
    const prefix = approved?.prefix ?? instructions(trial.profile, trial.harness);
    const question = approved?.question ?? promptFor(task, trial.turns);
    const prompt = prefix + "\n" + question;
    if (signal.aborted) {
      result.observed.status = "interrupted";
      return result;
    }
    result.started = true;
    result.observed = await client(trial, work, prompt, seconds, signal);
    evaluateSubmission(work, before, folder, result, approved?.suite);
  } catch (e) {
    result.checks.push(
      "Evaluation error: " + redact(e instanceof Error ? e.message : "unknown").slice(0, 250),
    );
  } finally {
    work.cleanup();
  }
  return result;
}

export async function executePlan(
  plan: Plan,
  signal: AbortSignal,
  onUpdate: (folder: string) => void,
) {
  preflight(plan.options.harness, plan.options.suite);
  const folder = join(root, "runs", plan.id);
  mkdirSync(join(root, "runs"), { recursive: true, mode: 0o700 });
  mkdirSync(folder, { mode: 0o700 });
  writeFileSync(join(folder, "manifest.json"), JSON.stringify(plan, null, 2));
  writeFileSync(join(folder, "results.jsonl"), "");
  writeFileSync(join(folder, "ratings.json"), "{}");
  console.log("Run", plan.id);
  const disabled = new Set<string>();
  try {
    for (const [i, trial] of plan.trials.entries()) {
      if (signal.aborted) break;
      const key = [trial.harness, trial.model, trial.effort].join(" ");
      if (disabled.has(key)) continue;
      const { client, prefix } = approvedInputs(plan, trial);
      const question = plan.snapshot.benchmark.prompts[trial.task];
      if (!question) throw Error("Missing approved task prompt: " + trial.task);
      const result = await attempt(trial, folder, plan.options.seconds, signal, client, {
        prefix,
        question,
        suite: plan.options.suite,
      });
      appendFileSync(
        join(folder, "results.jsonl"),
        JSON.stringify(resultSchema.parse(result)) + "\n",
      );
      console.log(
        i + 1,
        key,
        trial.profile,
        trial.task,
        result.observed.status,
        result.grade,
        result.observed.ms,
        result.observed.detail,
      );
      if (result.observed.status === "unsupported" || result.observed.status === "blocked")
        disabled.add(key);
    }
  } finally {
    onUpdate(folder);
  }
}
