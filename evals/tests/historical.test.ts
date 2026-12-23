import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { promptFor } from "../src/cases.js";
import { historical, referencePatch } from "../src/historical.js";
import { empty, type Options } from "../src/model.js";
import { report, rows } from "../src/report.js";
import { attempt, matrix } from "../src/runner.js";
import { repositoryTool, workspace } from "../src/workspace.js";

const options: Options = {
  harness: ["pi"],
  model: ["gpt-6-luna", "gpt-6.2-sol"],
  effort: ["high"],
  suite: "historical",
  profile: "controlled",
  repeat: 1,
  seconds: 240,
  turns: 10,
};
const hosts = {
  pi: {
    provider: "openai-codex" as const,
    version: "offline",
    authFile: false,
    models: { "gpt-6-luna": null, "gpt-6.2-sol": null },
  },
};

test("historical plans contain only the two pinned incidents with explicit budgets", () => {
  const { trials, excluded } = matrix(options, hosts);
  expect(excluded).toEqual([]);
  expect(trials).toHaveLength(4);
  expect(new Set(trials.map((t) => t.model + ":" + t.task)).size).toBe(4);
  expect(
    trials.every((t) => t.turns === 10 && t.task.startsWith("history-")),
  ).toBe(true);
  expect(() => matrix({ ...options, turns: undefined }, hosts)).toThrow(
    /turns/,
  );
  expect(() => matrix({ ...options, harness: ["codex"] }, hosts)).toThrow(/pi/);
});

const offline = test.runIf(process.platform === "darwin");
for (const task of historical) {
  const github = task.id === "history-github";
  const testPath = `test/${github ? "github" : "gitlab"}-delivery.test.ts`;
  offline(
    task.id +
      ": reference and regression tests stay out of the editable snapshot",
    () => {
      const { file, text } = referencePatch(task);
      const w = workspace(task);
      try {
        const tool = (name: string, args: object) =>
          repositoryTool(w, task.id, { name, args });
        const list = tool("repo_list", {}).text.split("\n");
        expect(list).toHaveLength(77);
        expect(list).toContain("src/engine.ts");
        expect(list).toContain(testPath);
        expect(
          list.some((p) => p.startsWith("dist/") || p.startsWith(".git/")),
        ).toBe(false);
        expect(tool("repo_read", { file }).text).not.toBe(text);
        expect(promptFor(task, 10)).not.toContain(task.history.fix);
        expect(task.files[testPath]).not.toContain(
          github ? "without indexed search" : "rejects conflicting source",
        );
        expect(
          tool("repo_read", { file: "delivery/../../manifest.json" }).action,
        ).toBe("denied");
        expect(
          tool("repo_edit", {
            file: testPath,
            oldText: task.files[testPath],
            newText: "",
          }).action,
        ).toBe("denied");
        expect(w.capture().files).toEqual(task.files);
      } finally {
        w.cleanup();
      }
    },
  );

  // The unchanged parent still needs a diff to exercise the submission gate.
  for (const version of ["parent", "partial", "reference"])
    offline(
      `${task.id}: ${version} against public and held-out checks`,
      async () => {
        const folder = mkdtempSync(join(tmpdir(), "history-eval-"));
        try {
          const trial = matrix(options, hosts).trials.find(
            (t) => t.task === task.id,
          )!;
          const { file, text } = referencePatch(task);
          const replacement =
            version === "parent"
              ? task.files[file] + "\n"
              : version === "reference"
                ? text
                : github
                  ? text.replace(
                      "if (output.length < 100) {\n        return undefined;",
                      "if (output.length <= 100) {\n        return undefined;",
                    )
                  : text.replace(
                      'throw new AutopilotError("EFFECT_RECONCILIATION_FAILED", "GitLab merge request head identities disagree");',
                      "return sourceHead;",
                    );
          if (version === "partial") expect(replacement).not.toBe(text);
          const r = await attempt(
            trial,
            folder,
            10,
            new AbortController().signal,
            async (t, w) => {
              const actions = [];
              const edit = repositoryTool(w, t.task, {
                name: "repo_edit",
                args: { file, oldText: task.files[file], newText: replacement },
              });
              actions.push(
                edit.action,
                repositoryTool(w, t.task, { name: "repo_test", args: {} })
                  .action,
              );
              return {
                ...empty(),
                actions,
                turns: 3,
                detail: "",
                answer: "Tested the adapter",
                status: "completed",
              };
            },
          );
          expect(r.observed.actions).toEqual([
            "edit " + file,
            version === "parent" ? "test: failed" : "test: passed",
          ]);
          expect(r.checks, r.checks.join("\n")).toContain(
            "passed · strict TypeScript",
          );
          expect(r.checks).toContain(
            "passed · behavior: existing delivery tests",
          );
          expect(r.changed).toEqual([file]);
          expect(r.grade).toBe(version === "reference" ? "passed" : "failed");
          expect(r.behavior).toEqual({
            passed:
              version === "reference"
                ? 4
                : version === "parent"
                  ? 1
                  : github
                    ? 3
                    : 2,
            total: 4,
          });
          if (version === "reference") {
            const html = report(rows([r], {}), "historical");
            expect(html).toContain(task.history.base);
            expect(html).toContain(task.history.fix);
            expect(html).not.toContain("Closed-book responses");
          }
        } finally {
          rmSync(folder, { recursive: true, force: true });
        }
      },
      20000,
    );
}
