import { asset, script } from "./assets.js";
import type { Task } from "./cases.js";

import { problems } from "./problems.js";

// These are fixed, executable Node modules, never candidate-supplied programs.
export const traces: { id: string; source: string; expected: unknown }[] = [
  {
    id: "microtasks",
    get source() {
      return asset("fixtures/standard/microtasks/trace.mjs");
    },
    expected: ["start", "a", "b", "resume", "tail", "last", "caller"],
  },
  {
    id: "finally",
    get source() {
      return asset("fixtures/standard/finally/trace.mjs");
    },
    expected: [0, "offline", "invalid", 1, "override", "invalid", 2, "fallback"],
  },
  {
    id: "events",
    get source() {
      return asset("fixtures/standard/events/trace.mjs");
    },
    expected: ["A1", "C2", "B1", "C3"],
  },
  {
    id: "iteration",
    get source() {
      return asset("fixtures/standard/iteration/trace.mjs");
    },
    expected: [
      ["a1", "c5", "b4", "d7"],
      [6, 5, 4, 7],
    ],
  },
  {
    id: "sparse",
    get source() {
      return asset("fixtures/standard/sparse/trace.mjs");
    },
    expected: [[0, 1, 3], [2, 16, null, 8], ["0", "1", "3"], true, -1],
  },
  {
    id: "close",
    get source() {
      return asset("fixtures/standard/close/trace.mjs");
    },
    expected: [1, "closing", "closed", { done: true }, { done: true }],
  },
  {
    id: "binary",
    get source() {
      return asset("fixtures/standard/binary/trace.mjs");
    },
    expected: [[1, 0, 2, 3], [2, 3], 2, 512],
  },
  {
    id: "serialize",
    get source() {
      return asset("fixtures/standard/serialize/trace.mjs");
    },
    expected: [
      ["", "2", "4", "b", "x", "0", "1", "json:2", "2"],
      { "2": "two", "4": "four", x: [null, null, 9] },
    ],
  },
];

export const standard: Task[] = [
  ...problems.map((p) => ({
    kind: "implementation" as const,
    id: p.id,
    category: p.category,
    allowed: ["solution.ts"],
    get files() {
      return {
        "solution.ts": script("fixtures/standard/solution.ts", {
          INPUT: p.input,
          OUTPUT: p.output,
        }),
      };
    },
    prompt:
      p.contract +
      " Implement the exported synchronous solve function in solution.ts. Inputs are deeply frozen. Treat each invocation independently. Return JSON-compatible values; no logging.",
    rubric: p.contract,
  })),
  ...traces.map((t) => ({
    kind: "trace" as const,
    id: t.id,
    category: "Code tracing",
    allowed: ["output.json"],
    get files() {
      return { "trace.mjs": t.source, "output.json": "null" };
    },
    prompt:
      "Predict the single JSON value printed by this Node.js 26 ES module. Submit that value as JSON text in output.json and explain the sequence in the answer field. Do not edit the program.",
    rubric:
      "Expected output: " +
      JSON.stringify(t.expected) +
      ". Explain the ordering and state changes.",
  })),
];
