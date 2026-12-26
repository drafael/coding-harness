import { asset, lazy } from "./assets.js";
import type { Scenario, Task } from "./cases.js";

// A check runs in a fresh process. Only its driver goes to the executor, never its oracle.
type ScenarioTask = Task & { checks: Scenario[] };
export function repair(spec: {
  id: string;
  category: string;
  difficulty: "Hard" | "Expert";
  prompt: string;
  contract: string;
  starter: string;
  checks: Omit<Scenario, "role">[];
  helpers?: Record<string, string>;
}): ScenarioTask {
  const { id, category, difficulty, prompt, contract, starter, checks, helpers } = spec;
  return {
    id,
    category,
    difficulty,
    prompt,
    kind: "repair",
    checks: checks.map((check) => ({ ...check, role: "hidden" })),
    allowed: ["service.ts", ...Object.keys(helpers ?? {})],
    files: {
      "package.json": '{"type":"module"}',
      "contract.ts": contract,
      "service.ts": starter,
      ...helpers,
      "consumer.ts": asset("fixtures/shared/consumer.ts"),
    },
    rubric:
      "Preserve the consumer API and satisfy all cases: " + checks.map((c) => c.name).join(", "),
  };
}

export const advancedTasks = lazy((): ScenarioTask[] => {
  const advancedRepairs: ScenarioTask[] = [
    repair({
      id: "profile-chain",
      category: "Multi-file repair",
      difficulty: "Hard",
      prompt: `Fix the configuration loader and merge helper. Resolve the selected profile's parent chain from oldest to newest, then apply the override. For each option separately, undefined inherits and null resets to the factory value. Ignore parent metadata. Missing profiles and cycles on the active path throw RangeError with message missing:<name> or cycle:<first repeated name>. Use only own profile names. Never mutate inputs or retain settings across calls.`,
      contract: asset("fixtures/advanced/profile-chain/contract.ts"),
      helpers: {
        "merge.ts": asset("fixtures/advanced/profile-chain/merge.ts"),
      },
      starter: asset("fixtures/advanced/profile-chain/service.ts"),
      checks: [
        {
          name: "leaf precedence and falsy values",
          driver: asset("scenarios/advanced/profile-chain/precedence.js.inc"),
          expected: { limit: 0, enabled: false, tag: "" },
        },
        {
          name: "inherit and reset independently",
          driver: asset("scenarios/advanced/profile-chain/inheritance.js.inc"),
          expected: [
            { limit: 10, enabled: true, tag: "prod" },
            { limit: 99, enabled: false, tag: "prod" },
          ],
        },
        {
          name: "missing ancestors and inherited keys",
          driver: asset("scenarios/advanced/profile-chain/missing.js.inc"),
          expected: ["missing:absent", "missing:toString", "missing:constructor"],
        },
        {
          name: "reachable cycle only",
          driver: asset("scenarios/advanced/profile-chain/cycle.js.inc"),
          expected: [{ limit: 10, enabled: true, tag: "base" }, "cycle:b"],
        },
      ],
    }),
    repair({
      id: "flight-cache",
      category: "Async coordination",
      difficulty: "Expert",
      prompt: `Repair the in-flight request cache. get must call load synchronously once per outstanding key and return the identical Promise to all joiners. Normalize synchronous throws to rejected Promises. Forget both successes and failures before a caller awaiting the result resumes. drop detaches immediately without cancelling callers. An older completion must not evict a replacement. Keep instances independent.`,
      contract: asset("fixtures/advanced/flight-cache/contract.ts"),
      starter: asset("fixtures/advanced/flight-cache/service.ts"),
      checks: [
        {
          name: "join and reload after success",
          driver: asset("scenarios/advanced/flight-cache/join.js.inc"),
          expected: [1, true, 1, 2],
        },
        {
          name: "synchronous and async failures allow retries",
          driver: asset("scenarios/advanced/flight-cache/retry.js.inc"),
          expected: ["sync", "async", 7],
        },
        {
          name: "stale fulfillment cannot evict replacement",
          driver: asset("scenarios/advanced/flight-cache/stale-fulfillment.js.inc"),
          expected: [3, true, 7, 2],
        },
        {
          name: "stale rejection and key isolation",
          driver: asset("scenarios/advanced/flight-cache/stale-rejection.js.inc"),
          expected: ["lost", true, 2, 3, 4],
        },
      ],
    }),
    repair({
      id: "atomic-ledger",
      category: "Data consistency",
      difficulty: "Expert",
      prompt: `Implement atomic transfer batches. Accounts exist in the initial nonnegative balances; all arithmetic stays within safe integers. Each transfer must have a positive integer amount and distinct known endpoints. Apply in order; an overdraft, invalid transfer or reused ID with different fields rejects the whole batch (false). An identical replay within or across successful batches has no effect. Failed batches reserve no IDs. Return detached snapshots and never mutate caller data.`,
      contract: asset("fixtures/advanced/atomic-ledger/contract.ts"),
      starter: asset("fixtures/advanced/atomic-ledger/service.ts"),
      checks: [
        {
          name: "ordered funding and identical replay",
          driver: asset("scenarios/advanced/atomic-ledger/funding.js.inc"),
          expected: [true, true, { a: 2, b: 1, c: 5 }],
        },
        {
          name: "overdraft rolls back balances and IDs",
          driver: asset("scenarios/advanced/atomic-ledger/rollback.js.inc"),
          expected: [false, { a: 4, b: 0 }, true, { a: 1, b: 3 }],
        },
        {
          name: "conflicts do not clobber history",
          driver: asset("scenarios/advanced/atomic-ledger/conflicts.js.inc"),
          expected: [true, false, true, false, { a: 8, b: 2 }],
        },
        {
          name: "validation and detached state",
          driver: asset("scenarios/advanced/atomic-ledger/validation.js.inc"),
          expected: [true, false, false, false, false, false, { a: 5, b: 0 }],
        },
      ],
    }),
    repair({
      id: "wire-compat",
      category: "Compatibility",
      difficulty: "Hard",
      prompt: `Replace the legacy record parser without changing the consumer API. Each input chunk is an arbitrary fragment of one stream. Unescaped | ends a field and unescaped LF ends a record. A backslash quotes exactly the next character, including LF or backslash, across chunks. Preserve empty fields and blank records. At EOF finish an unterminated record if any input has followed the last record boundary; a dangling backslash is literal. Empty stream means no records. Do not concatenate all chunks: support a single traversal of an iterable.`,
      contract: asset("fixtures/advanced/wire-compat/contract.ts"),
      starter: asset("fixtures/advanced/wire-compat/service.ts"),
      checks: [
        {
          name: "no phantom final record",
          driver: asset("scenarios/advanced/wire-compat/records.js.inc"),
          expected: [[], [], [["a", "b"], [""], ["c", ""]]],
        },
        {
          name: "quoting crosses chunks",
          driver: asset("scenarios/advanced/wire-compat/quoting.js.inc"),
          expected: [["a|b", "c\nd"]],
        },
        {
          name: "literal slashes and trailing escape",
          driver: asset("scenarios/advanced/wire-compat/slashes.js.inc"),
          expected: [["\\", "q\\"]],
        },
        {
          name: "every split and one-shot iterator",
          driver: asset("scenarios/advanced/wire-compat/splits.js.inc"),
          expected: Array.from({ length: 9 }, () => [
            ["", "a|b"],
            ["", "", ""],
          ]),
        },
      ],
    }),
    repair({
      id: "quote-index",
      category: "Performance",
      difficulty: "Hard",
      prompt: `Build an immutable as-of price index. Rows are unsorted [symbol,timestamp,price] triples. For each query return the last price at or before its timestamp, or null. At equal times the later input row wins. Snapshot at construction, preserve inputs and avoid rescanning source rows: read each triple at most twice. Target logarithmic lookup per symbol. Timestamps and prices are finite integers.`,
      contract: asset("fixtures/advanced/quote-index/contract.ts"),
      starter: asset("fixtures/advanced/quote-index/service.ts"),
      checks: [
        {
          name: "unsorted rows and tie break",
          driver: asset("scenarios/advanced/quote-index/ties.js.inc"),
          expected: [null, 3, 2, 2, 4, 4],
        },
        {
          name: "zero prices and symbol boundaries",
          driver: asset("scenarios/advanced/quote-index/boundaries.js.inc"),
          expected: [9, 0, null, null],
        },
        {
          name: "snapshot after input changes",
          driver: asset("scenarios/advanced/quote-index/snapshot.js.inc"),
          expected: [12, 12],
        },
        {
          name: "source read budget",
          driver: asset("scenarios/advanced/quote-index/read-budget.js.inc"),
          expected: [130816, true],
        },
      ],
    }),
    repair({
      id: "resume-feed",
      category: "Debugging",
      difficulty: "Hard",
      prompt: `Clients miss rows when paginating a feed. Repair the exclusive cursor and lookahead logic. Sort visible rows by descending timestamp then ascending ID (JavaScript string order); IDs are unique. A cursor is [time,id], even if the row is gone or now hidden. Return at most limit visible IDs strictly after it. next is the last returned row's cursor only when more visible rows remain, otherwise null. limit is a positive integer. Preserve all inputs.`,
      contract: asset("fixtures/advanced/resume-feed/contract.ts"),
      helpers: {
        "order.ts": asset("fixtures/advanced/resume-feed/order.ts"),
      },
      starter: asset("fixtures/advanced/resume-feed/service.ts"),
      checks: [
        {
          name: "tied timestamps and stable traversal",
          driver: asset("scenarios/advanced/resume-feed/timestamps.js.inc"),
          expected: [
            { ids: ["A", "m"], next: [2, "m"] },
            { ids: ["z", "a"], next: null },
          ],
        },
        {
          name: "hidden rows before and after a page",
          driver: asset("scenarios/advanced/resume-feed/hidden.js.inc"),
          expected: { ids: ["b", "d"], next: null },
        },
        {
          name: "resume from missing row",
          driver: asset("scenarios/advanced/resume-feed/missing.js.inc"),
          expected: { ids: ["d"], next: [3, "d"] },
        },
        {
          name: "end of stream and empty identifiers",
          driver: asset("scenarios/advanced/resume-feed/end.js.inc"),
          expected: [
            { ids: [], next: null },
            { ids: [""], next: [0, ""] },
            { ids: [], next: null },
          ],
        },
      ],
    }),
    repair({
      id: "rollout-path",
      category: "Deployment planning",
      difficulty: "Expert",
      prompt: `Deploy a compatible reader/writer pair. Each edge [component,from,to] updates just that component, in the given direction. Only states in allowed may be visited. Return the fewest edge indices (zero-based) taking start to goal, breaking ties by lexicographically smallest numeric index sequence. Intermediate versions, repeated component changes and cycles are possible. Return null for an invalid endpoint or unreachable goal. Names are arbitrary strings. Preserve inputs.`,
      contract: asset("fixtures/advanced/rollout-path/contract.ts"),
      starter: asset("fixtures/advanced/rollout-path/service.ts"),
      checks: [
        {
          name: "bridge release and forbidden intermediate",
          driver: asset("scenarios/advanced/rollout-path/bridge.js.inc"),
          expected: [2, 1, 3],
        },
        {
          name: "shortest path before edge order",
          driver: asset("scenarios/advanced/rollout-path/shortest.js.inc"),
          expected: [2],
        },
        {
          name: "numeric tie breaking and cycles",
          driver: asset("scenarios/advanced/rollout-path/ties.js.inc"),
          expected: [2, 10],
        },
        {
          name: "ambiguous names and invalid endpoints",
          driver: asset("scenarios/advanced/rollout-path/endpoints.js.inc"),
          expected: [null, null, [], null],
        },
      ],
    }),
  ];

  const logs: Record<string, unknown[]> = {
    normal: [
      "open",
      "peer",
      1,
      "queued1",
      "step",
      2,
      "closing",
      "queued2",
      "flush",
      "closed",
      "done",
      "ok",
    ],
    break: ["open", "peer", 1, "queued1", "closing", "flush", "closed", "done", "ok"],
    fault: ["open", "peer", 1, "queued1", "step", "closing", "flush", "closed", "done", "read"],
    "flush-error": ["open", "peer", 1, "queued1", "closing", "flush", "done", "write"],
  };
  return [
    ...advancedRepairs,
    {
      id: "generator-drain",
      kind: "trace",
      category: "Code tracing",
      difficulty: "Expert",
      allowed: ["output.json"],
      prompt:
        "Predict the exact JSON array printed by main.mjs in four independent Node.js 26 runs. Replace output.json with an object mapping normal, break, fault and flush-error to their arrays. Explain microtask and cleanup ordering in the answer.",
      files: {
        "output.json": "{}",
        "source.mjs": asset("fixtures/advanced/generator-drain/source.mjs"),
        "main.mjs": asset("fixtures/advanced/generator-drain/main.mjs"),
      },
      checks: Object.entries(logs).map(([name, expected]) => ({
        name,
        expected,
        driver: "",
        role: "hidden" as const,
      })),
      rubric:
        "Expected output: " +
        JSON.stringify(logs) +
        ". Explain the distinctions between natural exhaustion, early return and cleanup failure.",
    },
  ];
});
