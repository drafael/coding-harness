import { z } from "zod";
import { createHash, randomInt } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

export const root = join(homedir(), ".local", "share", "harness-eval");
export const digest = (data: string) => createHash("sha256").update(data).digest("hex");
export const harness = z.enum(["pi", "codex"]);
export const effort = z.enum(["medium", "high", "xhigh"]);
export const model = z
  .string()
  .regex(/^gpt-6(?:\.\d+)?(?:-[a-z0-9]+)*$/)
  .refine((id) => !id.endsWith("-latest"), "Specify an exact GPT-6 ID");
export const profile = z.enum([
  "controlled",
  "agents",
  "typescript-coder",
  "debug-error",
  "skills",
  "combined",
  "personal",
]);
export const options = z.strictObject({
  harness: z.array(harness).nonempty(),
  model: z.array(model).nonempty(),
  effort: z.array(effort).nonempty(),
  suite: z.enum(["smoke", "standard", "advanced", "autonomous", "historical", "upstream", "probe"]),
  profile: z.union([profile, z.array(profile).min(2)]),
  instructionsAt: effort.optional(),
  repeat: z.number().int().positive(),
  seconds: z.number().int().positive(),
  turns: z.number().int().positive().optional(),
});
export type Options = z.infer<typeof options>;
export type Harness = z.infer<typeof harness>;
export function providerFor(harness: Harness): "openai" | "openai-codex" {
  return harness === "pi" ? "openai-codex" : "openai";
}
export const trial = z.strictObject({
  harness,
  model,
  effort,
  profile,
  task: z.string(),
  turns: z.number().int().positive().optional(),
  repeat: z.number().int().positive(),
  id: z.uuid(),
  provider: z.enum(["openai-codex", "openai"]),
});
export type Trial = z.infer<typeof trial>;
// A slot is independent of the random ID and the shuffled execution order.
export function trialSlot(t: Trial) {
  return JSON.stringify([
    t.harness,
    t.model,
    t.effort,
    t.provider,
    t.profile,
    t.task,
    t.repeat,
    t.turns,
  ]);
}

const count = z.number().nonnegative().nullable();
export const telemetry = z.object({
  model: z.string().nullable(),
  effort: z.string().nullable(),
  provider: z.string().nullable(),
  input: count,
  output: count,
  cache: count,
  reasoning: count,
  cost: count,
  firstMs: count,
  ms: count,
  actions: z.array(z.string()),
  turns: z.number().int().nonnegative().optional(),
  answer: z.string(),
  status: z.enum([
    "completed",
    "timeout",
    "turn-limit",
    "blocked",
    "unsupported",
    "infrastructure-error",
    "interrupted",
  ]),
  detail: z.string(),
});
export type Telemetry = z.infer<typeof telemetry>;
export function empty(): Telemetry {
  return {
    model: null,
    provider: null,
    effort: null,
    input: null,
    output: null,
    cache: null,
    reasoning: null,
    cost: null,
    ms: null,
    firstMs: null,
    actions: [],
    answer: "",
    status: "infrastructure-error",
    detail: "No final answer",
  };
}
export const result = trial
  .extend({
    category: z.string(),
    observed: telemetry,
    checks: z.array(z.string()),
    behavior: z
      .object({
        passed: z.number().int().nonnegative(),
        total: z.number().int().positive(),
      })
      .refine(({ passed, total }) => passed <= total, "Passed checks exceed total")
      .optional(),
    grade: z.enum(["passed", "failed", "pending", "inconclusive"]),
    started: z.boolean(),
    changed: z.array(z.string()),
  })
  .refine(
    (r) => r.started || r.observed.status !== "completed",
    "A completed trial must have started",
  )
  .refine(
    (r) => r.grade === "inconclusive" || r.observed.status === "completed",
    "Only completed trials can be graded",
  )
  .refine(
    (r) =>
      !r.behavior ||
      r.grade === "failed" ||
      (r.grade === "passed" && r.behavior.passed === r.behavior.total),
    "Behavior checks contradict grade",
  );
export type Result = z.infer<typeof result>;
export const evidence = z.object({
  task: z.string(),
  valid: z.boolean(),
  unchanged: z.boolean(),
  index: z.boolean(),
  actual: z.unknown(),
  compiled: z.boolean().optional(),
  problem: z.string(),
});
export type Evidence = z.infer<typeof evidence>;

export const criteria = ["accuracy", "clarity", "relevance", "simplicity", "evidence"] as const;
export const rating = z.strictObject({
  decision: z.enum(["pass", "fail", "pending"]),
  scores: z.array(z.number().int().min(0).max(4).nullable()).length(criteria.length),
  notes: z.string(),
});
export const ratings = z.record(z.uuid(), rating);
export type Ratings = z.infer<typeof ratings>;
export function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
export function verification(r: Result) {
  const o = r.observed;
  const fields = ["model", "effort", "provider"] as const;
  if (fields.some((k) => o[k] !== null && o[k] !== r[k])) return "mismatch";
  return fields.every((k) => o[k] !== null) ? "confirmed" : "unconfirmed";
}

export function redact(s: string) {
  return s
    .replace(/\b(?:Bearer\s+|sk-|ghp_|github_pat_)[\w.+/=-]+/gi, "[redacted]")
    .replaceAll(homedir(), "~");
}
