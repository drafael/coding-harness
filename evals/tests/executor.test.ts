import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { empty } from "../src/model.js";
import { attempt } from "../src/runner.js";
import { referenceRepair, testFixture } from "./fixtures.js";

// Simulate an unavailable sandbox, not a program that ran and failed.
vi.mock("node:child_process", async (load) => {
  const child = await load<typeof import("node:child_process")>();
  return {
    ...child,
    spawnSync: () => child.spawnSync("/dev/null/unavailable-executor", { encoding: "utf8" }),
  };
});

test.each(["page", "flight-cache"])(
  "%s: executor launch failure is not a wrong answer",
  async (task) => {
    const folder = mkdtempSync(join(tmpdir(), "executor-"));
    try {
      const files =
        task === "page" ? { "page.ts": testFixture("smoke/good/page.ts") } : referenceRepair(task);
      const result = await attempt(
        {
          task,
          id: randomUUID(),
          repeat: 1,
          model: "gpt-6-luna",
          effort: "high",
          harness: "pi",
          provider: "openai-codex",
          profile: "controlled",
        },
        folder,
        30,
        new AbortController().signal,
        async () => ({
          ...empty(),
          status: "completed",
          answer: JSON.stringify({ answer: "repair", files }),
        }),
      );
      const saved = JSON.parse(readFileSync(join(folder, result.id + ".json"), "utf8"));
      expect(saved.after.files).toMatchObject(files);
      expect(saved).not.toHaveProperty("observation");
      expect(result.grade).toBe("inconclusive");
      expect(result.behavior).toBeUndefined();
      expect(result.checks).toEqual([
        expect.stringMatching(/Evaluation error: Executor unavailable.*ENOTDIR/),
      ]);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  },
);
