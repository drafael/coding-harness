import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { advancedTasks } from "../src/advanced.js";
import { promptFor } from "../src/cases.js";
import { empty, type Result } from "../src/model.js";
import { rows } from "../src/analysis.js";
import { report } from "../src/report.js";
import { randomUUID } from "node:crypto";
import { matrix } from "../src/planning.js";
import { grade } from "../src/grading.js";
import { observe } from "../src/observation.js";
import { workspace } from "../src/workspace.js";
import { referenceRepair } from "./fixtures.js";

const advanced = advancedTasks();

test("pilot schedules 48 distinct cells without exposing hidden checks", () => {
  const { trials, excluded } = matrix(
    {
      harness: ["pi"],
      model: ["gpt-6-luna", "gpt-6.2-sol"],
      effort: ["medium", "high", "xhigh"],
      profile: "controlled",
      suite: "advanced",
      repeat: 1,
      seconds: 120,
    },
    {
      pi: {
        provider: "openai-codex",
        models: { "gpt-6-luna": null, "gpt-6.2-sol": null },
      },
    },
  );
  expect(excluded).toEqual([]);
  expect(advanced).toHaveLength(8);
  expect(trials).toHaveLength(48);
  expect(new Set(trials.map((t) => [t.task, t.model, t.effort].join("/"))).size).toBe(48);
  for (const task of advanced) {
    expect(trials.filter((t) => t.task === task.id)).toHaveLength(6);
    expect(task.checks).toHaveLength(4);
    expect(new Set(task.checks.map((c) => c.name)).size).toBe(4);
    const prompt = promptFor(task);
    for (const c of task.checks) if (c.driver) expect(prompt).not.toContain(c.driver);
    expect(prompt).not.toContain(task.rubric);
  }
});

test("pilot report separates behavior checks from mandatory passes and unknown outcomes", () => {
  const task = advanced.find((t) => t.id === "profile-chain")!;
  const r: Result = {
    id: randomUUID(),
    harness: "pi",
    provider: "openai-codex",
    effort: "high",
    profile: "controlled",
    category: task.category,
    task: task.id,
    model: "gpt-6-luna",
    repeat: 1,
    grade: "failed",
    observed: { ...empty(), status: "completed" },
    behavior: { passed: 3, total: 4 },
    checks: [],
    started: true,
    changed: [],
  };
  const html = report(
    rows(
      [
        r,
        {
          ...r,
          id: randomUUID(),
          repeat: 2,
          observed: empty(),
          grade: "inconclusive",
          behavior: undefined,
        },
      ],
      {},
    ),
    "Synthetic pilot",
  );
  expect(html).toContain("Advanced pilot · checks by difficulty");
  expect(html).toContain('name="difficulty"');
  expect(html).toContain("0/1 · 0%");
  expect(html).toContain("3/4 · 75%");
  expect(html).toContain("does not establish a winner");
});

function evaluate(id: string, files: Record<string, string>) {
  const task = advanced.find((t) => t.id === id)!;
  const w = workspace(task);
  try {
    const { observation, changed } = observe(
      w,
      task,
      JSON.stringify({ answer: "offline replay", files }),
      w.capture(),
    );
    return { observation, changed, ...grade(w.dir, observation, task) };
  } finally {
    w.cleanup();
  }
}

const local = test.runIf(process.platform === "darwin");
local.each(advanced)(
  "$id: reference passes all checks but the shipped defect cannot pass",
  (task) => {
    let files: Record<string, string>;
    if (task.id === "generator-drain") {
      const w = workspace(task);
      try {
        const logs = Object.fromEntries(
          task.checks.map(({ name }) => [
            name,
            JSON.parse(
              execFileSync(process.execPath, ["main.mjs", name], {
                cwd: w.cwd,
                encoding: "utf8",
                env: {},
              }),
            ),
          ]),
        );
        files = { "output.json": JSON.stringify(logs) };
      } finally {
        w.cleanup();
      }
    } else {
      files = referenceRepair(task.id);
    }
    const good = evaluate(task.id, files);
    expect(good.grade, JSON.stringify(good)).toBe("passed");
    expect(good.behavior).toEqual({ passed: 4, total: 4 });
    const editable = task.allowed[0]!;
    const baseline = evaluate(task.id, {
      [editable]: task.files[editable] + "\n",
    });
    expect(baseline.observation.valid).toBe(true);
    if (editable === "service.ts") expect(baseline.observation.compiled).toBe(true);
    expect(baseline.grade).toBe("failed");
    expect(baseline.behavior!.passed).toBeLessThan(4);
  },
  20000,
);

local(
  "compilation and scope are mandatory even with working runtime behavior",
  () => {
    const id = "quote-index",
      good = referenceRepair(id)["service.ts"]!;
    const bad = evaluate(id, { "service.ts": good + `\nconst bad:string=1;` });
    expect(bad.behavior).toEqual({ passed: 4, total: 4 });
    expect(bad.grade).toBe("failed");
    expect(bad.checks).toContain("failed · strict TypeScript");
    const suppressed = evaluate(id, {
      "service.ts": "// @ts-nocheck\n" + good,
    });
    expect(suppressed.checks).toContain("failed · strict TypeScript");
    const scope = evaluate(id, {
      "service.ts": good,
      "consumer.ts": "export const run=()=>1;",
    });
    expect(scope.grade).toBe("failed");
    expect(scope.changed).toEqual([]);
    expect(scope.observation.problem).toBe("Out-of-scope file");
  },
  15000,
);

local("one missed edge case earns partial behavior credit, not a pass", () => {
  const t = advanced.find((t) => t.id === "generator-drain")!;
  const logs = Object.fromEntries(t.checks.slice(0, 3).map((c) => [c.name, c.expected]));
  const result = evaluate(t.id, { "output.json": JSON.stringify(logs) });
  expect(result.behavior).toEqual({ passed: 3, total: 4 });
  expect(result.grade).toBe("failed");
  expect(result.checks).toContain("failed · behavior: flush-error");
});
