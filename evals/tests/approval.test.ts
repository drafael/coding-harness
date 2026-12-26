import { expect, test, vi } from "vitest";
import {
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

// A disposable managed CLI reports a failed first request, then updates its own
// entry point without changing its advertised version. No real provider is used.
const fakePi = `
const fs = require("node:fs");
const args = process.argv;
if (args.includes("--version")) console.log("1.0.0");
else if (args.includes("--help"))
  console.log("--no-tools --no-session --no-mcp --no-extensions --thinking --offline --tools --extension --no-builtin-tools");
else if (args.includes("--list-models")) console.log("openai-codex gpt-6-test");
else if (args.includes("--print")) {
  const bridge = args[args.indexOf("--extension") + 1];
  fs.appendFileSync(process.env.PI_CODING_AGENT_DIR + "/requests", fs.readFileSync(bridge));
  fs.appendFileSync(__filename, "\\n// changed");
  console.log(JSON.stringify({type:"error", message:"offline fixture"}));
}
`;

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
      const { plan, approve, executePlan } = await import("../src/runner.js");
      const { root } = await import("../src/model.js");
      expect(root).toBe(join(home, ".local/share/harness-eval"));
      process.chdir(home);
      symlinkSync(join(cwd, "node_modules"), "node_modules", "dir");
      mkdirSync("dist");
      mkdirSync("grader");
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

      const second = prepare();
      await expect(executePlan(second, signal, update)).rejects.toThrow("CLI changed");

      expect(readFileSync(join(agent, "requests"), "utf8")).toBe("// approved");
      const saved = readFileSync(join(root, "runs", second.id, "results.jsonl"), "utf8");
      expect(JSON.parse(saved)).toMatchObject({ id: second.trials[0]!.id, grade: "inconclusive" });
      expect(update).toHaveBeenCalledTimes(2);
    } finally {
      process.chdir(cwd);
      vi.unstubAllEnvs();
      vi.resetModules();
      rmSync(home, { recursive: true, force: true });
    }
  },
  15000,
);
