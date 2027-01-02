import { expect, test, vi } from "vitest";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testFixture } from "./fixtures.js";

// A disposable managed CLI reports a failed first request, then updates its own
// entry point without changing its advertised version. No real provider is used.
const fakePi = testFixture("pi.cjs");

test.runIf(process.platform === "darwin")(
  "an approved run stops before a changed build or CLI receives the next prompt",
  async () => {
    const cwd = process.cwd();
    const home = realpathSync(mkdtempSync(join(tmpdir(), "approval-")));
    const agent = join(home, ".pi/agent");
    const bin = join(agent, "install/releases/1.0.0/node_modules/.bin");
    try {
      mkdirSync(bin, { recursive: true });
      writeFileSync(join(bin, "pi"), fakePi);
      writeFileSync(join(agent, "install/current-version"), "1.0.0");
      vi.stubEnv("HOME", home);
      vi.resetModules();
      const { executePlan } = await import("../src/runner.js");
      const { plan, approve } = await import("../src/planning.js");
      const { root } = await import("../src/model.js");
      expect(root).toBe(join(home, ".local/share/harness-eval"));
      process.chdir(home);
      symlinkSync(join(cwd, "node_modules"), "node_modules", "dir");
      mkdirSync("dist");
      mkdirSync("grader");
      cpSync(join(cwd, "src"), "src", { recursive: true });
      for (const directory of ["fixtures", "scenarios", "executors"]) {
        cpSync(join(cwd, directory), directory, { recursive: true });
      }
      for (const file of [
        "package.json",
        "package-lock.json",
        "report.css",
        "grader/acceptance.test.ts",
      ])
        writeFileSync(file, "");
      const prepare = () => {
        writeFileSync("dist/pi-tools.js", "// approved");
        const { path, approval } = plan({
          suite: "autonomous",
          turns: 2,
          harness: ["pi"],
          model: ["gpt-6-test"],
          profile: "controlled",
          effort: ["high"],
          repeat: 1,
          seconds: 10,
        });
        return approve(path, approval);
      };
      const signal = new AbortController().signal;
      const update = vi.fn();
      const first = prepare();
      writeFileSync("dist/pi-tools.js", "// different");
      await expect(executePlan(first, signal, update)).rejects.toThrow("Build changed");
      expect(readFileSync(join(root, "runs", first.id, "results.jsonl"), "utf8")).toBe("");

      for (const page of ["report", "review"]) {
        const bundle = "dist/" + page + ".browser.js";
        writeFileSync(bundle, "// approved script");
        const beforeEdit = prepare();
        writeFileSync(bundle, "// replaced after approval");
        await expect(executePlan(beforeEdit, signal, update)).rejects.toThrow("Build changed");
        expect(readFileSync(join(root, "runs", beforeEdit.id, "results.jsonl"), "utf8")).toBe("");
      }

      const changedAsset = prepare();
      const driver = "scenarios/autonomous/reproduce.js.inc";
      writeFileSync(driver, "// changed");
      await expect(executePlan(changedAsset, signal, update)).rejects.toThrow(
        "Benchmark assets changed",
      );
      expect(readFileSync(join(root, "runs", changedAsset.id, "results.jsonl"), "utf8")).toBe("");
      cpSync(join(cwd, driver), driver);

      const changedSource = prepare();
      writeFileSync("src/problems.ts", "// changed grader dependency");
      await expect(executePlan(changedSource, signal, update)).rejects.toThrow("Build changed");
      expect(readFileSync(join(root, "runs", changedSource.id, "results.jsonl"), "utf8")).toBe("");
      cpSync(join(cwd, "src/problems.ts"), "src/problems.ts");

      const second = prepare();
      await expect(executePlan(second, signal, update)).rejects.toThrow("CLI changed");

      expect(readFileSync(join(agent, "requests"), "utf8")).toBe("// approved");
      const saved = readFileSync(join(root, "runs", second.id, "results.jsonl"), "utf8");
      expect(JSON.parse(saved)).toMatchObject({ id: second.trials[0]!.id, grade: "inconclusive" });
      expect(update).toHaveBeenCalledTimes(6);
    } finally {
      process.chdir(cwd);
      vi.unstubAllEnvs();
      vi.resetModules();
      rmSync(home, { recursive: true, force: true });
    }
  },
  15000,
);
