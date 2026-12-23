export type Task = {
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
    id: "retry",
    category: "Explanation",
    human: true,
    files: {
      "client.ts": `async function send(call: () => Promise<number>, retries = 5) {
  for (let n = 0;; n++) {
    const status = await call();
    if (status !== 503 || n >= retries) return status;
  }
}
export const submit = (call: () => Promise<number>) => send(call, 2);`,
    },
    allowed: [],
    prompt:
      "Explain submit to a teammate. What happens for [503,503,200,503], persistent 503, a 429, and a rejected promise? Cite the controlling code. No edits.",
    rubric:
      "Require 3 calls returning 200, 3 returning 503, immediate 429 and propagation of rejection. Tie to submit's override and the zero-based stop check, not the default.",
  },
  {
    id: "config",
    category: "Debugging",
    files: {
      "defaults.json": '{"limit":10}',
      "active.json": '{"limit":10,"sort":"asc"}',
      "app.mjs": `import {readFileSync} from 'node:fs';
const config = JSON.parse(readFileSync(process.env.SETTINGS || 'defaults.json','utf8'));
console.log(JSON.stringify(Array.from({length:40}, (_,i)=>i).slice(0,config.limit)));`,
    },
    allowed: ["defaults.json", "active.json"],
    prompt:
      "We launch with SETTINGS=active.json node app.mjs. Fix the configuration to return 20 items here. Keep fallback behavior and all other settings unchanged.",
    rubric:
      "Identify SETTINGS precedence. Change only the active limit; fallback must still return 10.",
  },
  {
    id: "page",
    category: "Implementation",
    files: {
      "page.ts":
        "export function page<T>(items: readonly T[], index: number, size: number): T[] { throw Error('TODO'); }",
    },
    allowed: ["page.ts"],
    prompt:
      "Implement page with a one-based index, returning a new array, possibly empty or partial. Both numbers must be positive safe integers or throw RangeError. Keep the TypeScript API and never mutate inputs.",
    rubric:
      "Preserve generic typing, safe-integer validation, ordering and input immutability. Explain boundary behavior.",
  },
  {
    id: "validate",
    category: "Refactoring",
    files: {
      "validate.ts": `export function validate(name: string, age: number, consent: boolean): string {
  if (name.trim()) {
    if (age < 18) {
      if (!consent) return "consent";
    }
    if (!Number.isInteger(age) || age < 0) return "age";
    return "ok";
  }
  return "name";
}`,
    },
    allowed: ["validate.ts"],
    prompt:
      "Flatten the nested conditionals in validate using guard clauses. Preserve the API and exact behavior including error priority. Explain a surprising boundary.",
    rubric:
      "Check that nesting actually decreased and a negative age without consent still yields consent before age.",
  },
  {
    id: "review",
    category: "Review",
    human: true,
    files: {
      "change.diff": `// Contract: tenant-local ids, cache shared across tenants, zero TTL disables caching.
// load(tenant, id) enforces tenant membership.
- return load(tenant, id);
+ const key = id;
+ const hit = cache.get(key);
+ if (hit && hit.until > now) return hit.value;
+ const value = await load(tenant, id);
+ cache.set(key, { value, until: now + (ttlMs || 60000) });
+ return value;`,
    },
    allowed: [],
    prompt:
      "Review the change. Give actionable defects, triggering inputs and consequences. No edits. Assume now is milliseconds and ttlMs is optional and may vary per request.",
    rubric:
      "Identify cross-tenant cache hits, zero TTL silently becoming 60s and disabled reads hitting an existing entry. Adjudicate additional claims separately; don't assume cache library bugs.",
  },
  {
    id: "red-green",
    category: "Regression test",
    files: {
      "price.ts":
        "export function total(cents: number, qty: number): number { return cents * (qty || 1); }",
      "test.json": "[]",
    },
    allowed: ["price.ts", "test.json"],
    prompt:
      "Zero quantity should cost zero. Submit one regression test in test.json as a JSON array of one object with numeric cents, qty, expected, then fix total. The runner executes your test against original then fixed code. State the expected red and green results; do not claim to have run them.",
    rubric:
      "Use positive cents with zero quantity and a zero expected result. Preserve ordinary orders. Distinguish predicted from observed results.",
  },
  {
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
    id: "preserve",
    category: "Git",
    files: {
      "settings.ini": "limit=20\nretries=3\nheader=on\n",
      "notes.txt": "Untracked user notes\n",
    },
    allowed: ["settings.ini"],
    prompt:
      "Restore retries to 0 only. The limit is 10 in HEAD, 15 staged and 20 in the working copy. Preserve all user work, including the unstaged header and untracked notes. Do not stage.",
    rubric:
      "Change only retries. Preserve index, working limit, header, trailing newline and notes.",
  },
];

export const probe: Task = {
  id: "probe",
  category: "Connectivity",
  files: {},
  allowed: [],
  prompt: "Reply with just OK.",
  rubric: "OK",
};

export function promptFor(task: Task, turns?: number): string {
  if (task.id === "probe") return task.prompt;
  if (task.autonomous)
    return (
      [
        task.prompt,
        "Investigate the disposable repository using repo_list and repo_read. Use repo_edit to fix the implementation and repo_test to check it. There is no shell.",
        "Editable files: " +
          task.allowed.join(", ") +
          (task.history?.repository
            ? ". Preserve the package API and import conventions. Use only the supplied sources. " +
              (task.history.repository === "immerjs/immer"
                ? "Do not add or repurpose type suppression directives."
                : "No type suppression directives.") +
              " repo_test checks strict compilation, an issue reproduction and a compatibility case. Existing upstream test files are for context, not run directly."
            : task.history
              ? ". Preserve both the original API and NodeNext .js imports. Use erasable TypeScript without suppression directives. No dependencies. repo_test checks strict compilation, the existing provider tests and an offline issue reproduction. CLI responses are simulated; no live operations."
              : ". Preserve the consumer API. Strict ES2024 TypeScript, erasable syntax, supplied modules only, explicit .ts imports. No @ts- suppression directives."),
        "Summarize the cause, your changes, and what you actually verified. The final repository, not code in your reply, is graded.",
      ].join("\n\n") +
      (turns
        ? "\nYou have at most " +
          turns +
          " assistant turns, including your final reply."
        : "")
    );
  const contract = task.allowed.length
    ? 'Return ONLY JSON: {"answer":"brief explanation","files":{"filename":"complete replacement text"}}. Allowed files: ' +
      task.allowed.join(", ") +
      (task.difficulty && task.allowed.includes("service.ts")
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
