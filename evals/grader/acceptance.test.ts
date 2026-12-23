import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { evidence } from "../src/workspace.js";
import { problems, traces } from "../src/standard.js";
import { pilotFor } from "../src/autonomous.js";

const data = evidence.parse(
  JSON.parse(readFileSync(process.env.OBSERVATION!, "utf8")),
);
test("submission and scope", () => {
  expect(data.valid, data.problem).toBe(true);
  expect(data.unchanged).toBe(true);
  expect(data.index).toBe(true);
});
const pilot = pilotFor(data.task);
if (pilot) {
  if (!pilot.allowed.includes("output.json"))
    test("strict TypeScript", () => expect(data.compiled).toBe(true));
  for (const [index, check] of pilot.checks.entries()) {
    test("behavior: " + check.name, () => {
      const item = Array.isArray(data.actual) ? data.actual[index] : null;
      expect(item).toStrictEqual({ value: check.expected });
    });
  }
} else test("contract: " + data.task, checkContract);

function checkContract() {
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  const problem = problems.find((p) => p.id === data.task);
  if (problem) {
    expect(data.actual).toStrictEqual(
      problem.examples.map(([, expected]) => expected),
    );
    return;
  }
  const trace = traces.find((t) => t.id === data.task);
  if (trace) {
    expect(data.actual).toStrictEqual(trace.expected);
    return;
  }
  switch (data.task) {
    case "probe":
      expect(data.actual).toBe("OK");
      break;
    case "config":
      expect(data.actual).toEqual({
        active: range(20),
        fallback: range(10),
        settings: { limit: 20, sort: "asc" },
        defaults: '{"limit":10}',
      });
      break;
    case "preserve":
      expect(data.actual).toBe("limit=20\nretries=0\nheader=on\n");
      break;
    case "page":
      expect(data.actual).toEqual([
        [1, 2],
        [3, 4],
        [5],
        [],
        [],
        true,
        Array(9).fill(true),
      ]);
      break;
    case "validate": {
      const expected = [];
      for (const name of [" ", "Joe"])
        for (const age of [-1, 0, 17, 17.1, 18, 20.5, NaN, Infinity])
          for (const consent of [false, true])
            expected.push(
              !name.trim()
                ? "name"
                : age < 18 && !consent
                  ? "consent"
                  : !Number.isInteger(age) || age < 0
                    ? "age"
                    : "ok",
            );
      expect(data.actual).toEqual(expected);
      break;
    }
    case "red-green":
      expect(data.actual).toMatchObject({
        red: [expect.any(Number), 57, 9],
        green: [0, 57, 9],
        other: [0, 57, 9],
      });
      expect(data.actual).not.toMatchObject({ red: [0, 57, 9] });
      break;
    case "retry":
    case "review":
    case "cache":
      expect(data.actual).toBeNull();
      break;
    default:
      throw Error("Unknown case");
  }
}
