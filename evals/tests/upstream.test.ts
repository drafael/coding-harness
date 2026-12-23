import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { promptFor } from "../src/cases.js";
import { digest, root, type Options } from "../src/model.js";
import { grade, matrix } from "../src/runner.js";
import { upstream, upstreamPilot } from "../src/upstream.js";
import {
  observe,
  repositoryTool,
  verifyHistory,
  workspace,
} from "../src/workspace.js";

const options: Options = {
  suite: "upstream",
  harness: ["pi"],
  profile: "controlled",
  model: ["gpt-6.2-sol", "gpt-6-luna"],
  effort: ["high"],
  repeat: 1,
  turns: 16,
  seconds: 300,
};
const hosts = {
  pi: {
    provider: "openai-codex" as const,
    version: "offline",
    authFile: false,
    models: { "gpt-6.2-sol": null, "gpt-6-luna": null },
  },
};

test("plans paired upstream trials without reading source packs or submitting prompts", () => {
  const { trials, excluded } = matrix(options, hosts);
  expect(excluded).toEqual([]);
  expect(trials).toHaveLength(24);
  expect(new Set(upstream.map((t) => t.history.repository)).size).toBe(5);
  expect(new Set(upstream.map((t) => t.history.fix)).size).toBe(12);
  for (const task of upstream) {
    expect(
      trials
        .filter((t) => t.task === task.id)
        .map((t) => t.model)
        .sort(),
    ).toEqual([...options.model].sort());
    expect(promptFor(task, 16)).not.toContain(task.history.fix);
  }
  expect(() => matrix({ ...options, turns: undefined }, hosts)).toThrow(
    /turns/,
  );
  expect(() => matrix({ ...options, harness: ["codex"] }, hosts)).toThrow(/pi/);
});

// Preparation is opt-in. A partially provisioned cache should fail, not skip.
const prepared = test.runIf(
  process.platform === "darwin" && existsSync(join(root, "upstream")),
);
prepared(
  "pilot revision remains reproducible independently of the expanded suite",
  () => {
    expect(digest(JSON.stringify(upstreamPilot))).toBe(
      "3f56bfb09ac7e6a66fc4ff5dffdb9b618fe8eefa4edd0dbd1c820db2871ea7dd",
    );
    expect(digest(JSON.stringify(upstream))).not.toBe(
      digest(JSON.stringify(upstreamPilot)),
    );
  },
);

for (const task of upstream) {
  prepared(
    task.id + ": only the compatibility group passes before repair",
    () => verifyHistory([task]),
    15000,
  );
  if (task.id === "array-undo")
    prepared(
      "existing suppressions do not authorize a new one",
      () => {
        const w = workspace(task);
        try {
          const before = w.capture();
          const file = "src/core/proxy.ts";
          const original = before.files[file]!;
          const edit = repositoryTool(w, task.id, {
            name: "repo_edit",
            args: {
              file,
              oldText: original,
              newText:
                original + "\n// @ts-ignore\nconst hiddenError: string = 1;\n",
            },
          });
          expect(edit.action).toBe("edit " + file);
          expect(observe(w, task, "", before).observation.compiled).toBe(false);
        } finally {
          w.cleanup();
        }
      },
      15000,
    );
  for (const complete of [false, true]) {
    prepared(
      `${task.id}: ${complete ? "complete" : "partial"} repair after a public pass`,
      () => {
        const w = workspace(task);
        try {
          const before = w.capture();
          const tool = (name: string, args: object = {}) =>
            repositoryTool(w, task.id, { name, args });
          expect(before.files).toEqual(task.files);
          expect(before.files.LICENSE).toContain(
            "Permission is hereby granted",
          );
          expect(
            tool("repo_read", { file: "../" + task.history.sha256 + ".json" })
              .action,
          ).toBe("denied");
          expect(
            tool("repo_edit", {
              file: "package.json",
              oldText: before.files["package.json"],
              newText: "",
            }).action,
          ).toBe("denied");
          const patch = task.reference();
          let changes = patch;
          if (!complete) {
            function edit(
              file: string,
              from: string,
              to: string,
              source = patch[file],
            ) {
              if (!source?.includes(from))
                throw Error("Missing repair anchor: " + from);
              return { [file]: source.replace(from, to) };
            }
            switch (task.id) {
              case "draft-alias":
                // Only handle references stored in plain objects.
                changes = edit(
                  "src/core/finalize.ts",
                  "target[key] = finalValue\n\t\t\t\t\t\t\tmarkStateFinalized(state)",
                  "target[key] = finalValue\n\t\t\t\t\t\t\tif (!state.modified_) markStateFinalized(state)",
                  task.files["src/core/finalize.ts"],
                );
                break;
              case "map-upsert":
                changes = {
                  "src/plugins/mapset.ts": patch["src/plugins/mapset.ts"]!,
                };
                break;
              case "storage-switch":
                changes = edit(
                  "src/middleware/persist.ts",
                  "newOptions.storage && newOptions.storage !== storage",
                  "false",
                );
                break;
              case "migration-order":
                // Start the migration write but finish hydration without waiting.
                changes = edit(
                  "src/middleware/persist.ts",
                  "if (migrated) {\n          return setItem()",
                  "if (migrated) {\n          void setItem()",
                );
                break;
              case "late-dependency":
                changes = edit(
                  "src/vanilla/internals.ts",
                  "valueOrPromise.then(settle, settle)",
                  "valueOrPromise.then(settle, () => { pruneDependencies(); mountDependenciesIfAsync() })",
                );
                break;
              case "nested-notify":
                changes = edit(
                  "src/vanilla/internals.ts",
                  "unmountAtom(buildingBlocks, store, atom)\n    recomputeInvalidatedAtoms(buildingBlocks, store)",
                  "unmountAtom(buildingBlocks, store, atom)",
                );
                break;
              case "array-undo":
                // Mark just the final index, missing longer truncated ranges.
                changes = edit(
                  "src/core/proxy.ts",
                  "let i = +value; i < end",
                  "let i = Math.max(+value, end-1); i < end",
                );
                break;
              case "context-compose":
                changes = edit(
                  "src/machineFromJSON.ts",
                  "return { context: context ? { ...x.context, ...context } : undefined }",
                  "return { context }",
                  task.files["src/machineFromJSON.ts"],
                );
                break;
              case "shared-fetch":
                // Follow a single replacement but not a chain of cancellations.
                changes = edit(
                  "src/query.ts",
                  "return this.#retryer.promise",
                  "return this.#retryer.promise.catch(error => { if(error.silent && this.#retryer) return this.#retryer.promise; throw error })",
                  task.files["src/query.ts"],
                );
                break;
              case "query-gc":
                // Clear existing mutation timers but miss later scheduling by observers.
                changes = {
                  "src/mutationCache.ts": patch["src/mutationCache.ts"]!,
                };
                break;
              case "stream-cancel":
                // The old producer may resume after a new request has started.
                changes = {
                  "src/streamedQuery.ts": task.files[
                    "src/streamedQuery.ts"
                  ]!.replace(
                    "if (cancelled) {",
                    "if (cancelled || query?.state.fetchStatus === 'idle') {",
                  ),
                };
                break;
              case "parallel-conflict":
                // Direct children only: a target can be several levels down.
                changes = {
                  "src/stateUtils.ts": patch["src/stateUtils.ts"]!.replace(
                    "domain !== transition.source",
                    "domain.parent === transition.source",
                  ),
                };
                break;
              default:
                throw Error("Missing partial repair");
            }
          }
          for (const [file, newText] of Object.entries(changes)) {
            expect(newText).not.toBe(before.files[file]);
            expect(
              tool("repo_edit", { file, oldText: before.files[file], newText })
                .action,
            ).toBe("edit " + file);
          }
          const check = tool("repo_test");
          expect(check.action, check.text).toBe("test: passed");
          const { observation, changed } = observe(w, task, "", before);
          expect(changed.sort()).toEqual(Object.keys(changes).sort());
          const result = grade(w.dir, observation, task);
          expect(
            result.checks.slice(0, 4).every((s) => s.startsWith("passed · ")),
          ).toBe(true);
          expect(result.grade).toBe(complete ? "passed" : "failed");
          expect(result.behavior?.total).toBe(4);
          if (complete) expect(result.behavior?.passed).toBe(4);
          else {
            expect(result.behavior?.passed).toBeGreaterThanOrEqual(2);
            expect(result.behavior?.passed).toBeLessThan(4);
          }
        } finally {
          w.cleanup();
        }
      },
      15000,
    );
  }
}
