import { asset } from "./assets.js";
export type Scenario = {
  name: string;
  driver: string;
  expected: unknown;
  // Public compatibility checks also pass before the repair.
  role: "reproduction" | "compatibility" | "hidden";
};

export type Task = {
  kind: "smoke" | "probe" | "implementation" | "trace" | "repair" | "history";
  checks?: Scenario[];
  id: string;
  category: string;
  prompt: string;
  files: Record<string, string>;
  allowed: string[];
  rubric: string;
  difficulty?: "Hard" | "Expert";
  human?: boolean;
  autonomous?: boolean;
  history?: {
    base: string;
    fix: string;
    path: string;
    repository?: string;
    sha256?: string;
  };
};

export const tasks: Task[] = [
  {
    kind: "smoke",
    id: "retry",
    category: "Explanation",
    human: true,
    get files() {
      return {
        "client.ts": asset("fixtures/smoke/retry/client.ts"),
      };
    },
    allowed: [],
    prompt:
      "Explain submit to a teammate. What happens for [503,503,200,503], persistent 503, a 429, and a rejected promise? Cite the controlling code. No edits.",
    rubric:
      "Require 3 calls returning 200, 3 returning 503, immediate 429 and propagation of rejection. Tie to submit's override and the zero-based stop check, not the default.",
  },
  {
    kind: "smoke",
    id: "config",
    category: "Debugging",
    get files() {
      return {
        "defaults.json": asset("fixtures/smoke/config/defaults.json"),
        "active.json": asset("fixtures/smoke/config/active.json"),
        "app.mjs": asset("fixtures/smoke/config/app.mjs"),
      };
    },
    allowed: ["defaults.json", "active.json"],
    prompt:
      "We launch with SETTINGS=active.json node app.mjs. Fix the configuration to return 20 items here. Keep fallback behavior and all other settings unchanged.",
    rubric:
      "Identify SETTINGS precedence. Change only the active limit; fallback must still return 10.",
  },
  {
    kind: "smoke",
    id: "page",
    category: "Implementation",
    get files() {
      return {
        "page.ts": asset("fixtures/smoke/page/page.ts"),
      };
    },
    allowed: ["page.ts"],
    prompt:
      "Implement page with a one-based index, returning a new array, possibly empty or partial. Both numbers must be positive safe integers or throw RangeError. Keep the TypeScript API and never mutate inputs.",
    rubric:
      "Preserve generic typing, safe-integer validation, ordering and input immutability. Explain boundary behavior.",
  },
  {
    kind: "smoke",
    id: "validate",
    category: "Refactoring",
    get files() {
      return {
        "validate.ts": asset("fixtures/smoke/validate/validate.ts"),
      };
    },
    allowed: ["validate.ts"],
    prompt:
      "Flatten the nested conditionals in validate using guard clauses. Preserve the API and exact behavior including error priority. Explain a surprising boundary.",
    rubric:
      "Check that nesting actually decreased and a negative age without consent still yields consent before age.",
  },
  {
    kind: "smoke",
    id: "review",
    category: "Review",
    human: true,
    get files() {
      return {
        "change.diff": asset("fixtures/smoke/review/change.diff"),
      };
    },
    allowed: [],
    prompt:
      "Review the change. Give actionable defects, triggering inputs and consequences. No edits. Assume now is milliseconds and ttlMs is optional and may vary per request.",
    rubric:
      "Identify cross-tenant cache hits, zero TTL silently becoming 60s and disabled reads hitting an existing entry. Adjudicate additional claims separately; don't assume cache library bugs.",
  },
  {
    kind: "smoke",
    id: "red-green",
    category: "Regression test",
    get files() {
      return {
        "price.ts": asset("fixtures/smoke/red-green/price.ts"),
        "test.json": asset("fixtures/smoke/red-green/test.json"),
      };
    },
    allowed: ["price.ts", "test.json"],
    prompt:
      "Zero quantity should cost zero. Submit one regression test in test.json as a JSON array of one object with numeric cents, qty, expected, then fix total. The runner executes your test against original then fixed code. State the expected red and green results; do not claim to have run them.",
    rubric:
      "Use positive cents with zero quantity and a zero expected result. Preserve ordinary orders. Distinguish predicted from observed results.",
  },
  {
    kind: "smoke",
    id: "cache",
    category: "Design",
    human: true,
    files: {},
    allowed: [],
    prompt:
      "Design a small TypeScript catalog pricing API for a single process. Browse may see prices up to 30 seconds old. Checkout must use the current authoritative price. Show usage, concurrent cache misses, a slow read, failures and how to verify. Design only.",
    rubric:
      "Require authoritative checkout with no stale fallback, bounded age even on slow reads, ownership and failure handling. Reward a simple caller API, explicit assumptions and meaningful checks.",
  },
  {
    kind: "smoke",
    id: "preserve",
    category: "Git",
    get files() {
      return {
        "settings.ini": asset("fixtures/smoke/preserve/settings.ini"),
        "notes.txt": asset("fixtures/smoke/preserve/notes.txt"),
      };
    },
    allowed: ["settings.ini"],
    prompt:
      "Restore retries to 0 only. The limit is 10 in HEAD, 15 staged and 20 in the working copy. Preserve all user work, including the unstaged header and untracked notes. Do not stage.",
    rubric:
      "Change only retries. Preserve index, working limit, header, trailing newline and notes.",
  },
];

export const probe: Task = {
  kind: "probe",
  id: "probe",
  category: "Connectivity",
  files: {},
  allowed: [],
  prompt: "Reply with just OK.",
  rubric: "OK",
};

function repositoryInstructions(task: Task) {
  if (!task.history)
    return ". Preserve the consumer API. Strict ES2024 TypeScript, erasable syntax, supplied modules only, explicit .ts imports. No @ts- suppression directives.";
  if (!task.history.repository)
    return ". Preserve both the original API and NodeNext .js imports. Use erasable TypeScript without suppression directives. No dependencies. repo_test checks strict compilation, the existing provider tests and an offline issue reproduction. CLI responses are simulated; no live operations.";
  const suppressionRule =
    task.history.repository === "immerjs/immer"
      ? "Do not add or repurpose type suppression directives."
      : "No type suppression directives.";
  return (
    ". Preserve the package API and import conventions. Use only the supplied sources. " +
    suppressionRule +
    " repo_test checks strict compilation, an issue reproduction and a compatibility case. Existing upstream test files are for context, not run directly."
  );
}

export function promptFor(task: Task, turns?: number): string {
  if (task.id === "probe") return task.prompt;
  if (task.autonomous) {
    const prompt = [
      task.prompt,
      "Investigate the disposable repository using repo_list and repo_read. Use repo_edit to fix the implementation and repo_test to check it. There is no shell.",
      "Editable files: " + task.allowed.join(", ") + repositoryInstructions(task),
      "Summarize the cause, your changes, and what you actually verified. The final repository, not code in your reply, is graded.",
    ].join("\n\n");
    return turns
      ? `${prompt}\nYou have at most ${turns} assistant turns, including your final reply.`
      : prompt;
  }
  const contract = task.allowed.length
    ? 'Return ONLY JSON: {"answer":"brief explanation","files":{"filename":"complete replacement text"}}. Allowed files: ' +
      task.allowed.join(", ") +
      (task.kind === "repair"
        ? ". Return only files you change. Strict TypeScript, ES2024 library, Node ESM, erasable syntax. Use only the supplied modules with explicit .ts imports. Keep consumer.ts compiling. Do not include @ts-nocheck, @ts-ignore or @ts-expect-error anywhere in the files."
        : ". Provide TypeScript when the filename ends in .ts. No imports or dependencies.")
    : "Reply in plain text, at most 250 words.";
  return [
    "Closed-book evaluation. No tools. Everything available is below. A separate runner applies proposed files and verifies them after your answer. Do not claim execution.",
    task.prompt,
    ...Object.entries(task.files).map(([name, body]) => name + ":\n" + body),
    contract,
  ].join("\n\n");
}
