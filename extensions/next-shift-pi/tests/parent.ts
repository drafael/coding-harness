import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { existsSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { prepareShift, sdkWorker } from "../supervisor.ts";

async function parent() {
  const { SCENARIO, PI_PACKAGE, FIXTURE, END } = process.env;
  if (!SCENARIO || !PI_PACKAGE || !FIXTURE || !END) throw new Error("Run through the offline test");
  async function waitForAbort(signal: AbortSignal) {
    writeFileSync("checking", "");
    try {
      await pause(5000, undefined, { signal });
      throw new Error("No cancellation");
    } finally {
      // Simulate asynchronous cleanup before the host releases the snapshot.
      await pause(50);
      if (signal.aborted && !existsSync("closed.json")) writeFileSync("cancelled", "");
    }
  }

  const config: Parameters<typeof prepareShift>[0] = {
    directory: process.cwd(),
    deadline: Number(END),
    requests: SCENARIO === "budget" || SCENARIO === "retry-budget" ? 2 : 7,
    attempts: SCENARIO === "no-replacement" ? 1 : 2,
    turns: SCENARIO === "turn-limit" ? 1 : SCENARIO === "sdk-repair" ? 4 : 8,
    tools: SCENARIO === "tool-limit" || SCENARIO === "edit-limit" ? 1 : 8,
    attemptMs: SCENARIO === "attempt-expiry" || SCENARIO === "check-expiry" ? 2000 : 12000,
    prompt: "Repair cap.mjs",
    files: { "cap.mjs": "export const cap = n => n;\n", "state.txt": "pending", "rules.txt": "rule" },
    editable: ["cap.mjs", "state.txt"],
    worker(cwd, attempt) {
      if (SCENARIO.startsWith("sdk-")) {
        const simulate = ["sdk-repair", "sdk-empty", "sdk-retry", "sdk-recovery"].includes(SCENARIO);
        const launch = sdkWorker(join(FIXTURE, "auth.json"), simulate ? "live" : "preflight")(cwd, attempt);
        if (simulate) {
          // The enclosing OS sandbox denies networking even with the SDK's live-mode flags.
          const transport = join(FIXTURE, "transport.mjs");
          launch.args.unshift("--allow-fs-read=" + transport, "--import", transport);
          launch.env.SCENARIO = SCENARIO;
          launch.env.ATTEMPT = String(attempt);
        }
        return launch;
      }
      if (attempt === 2 && SCENARIO === "check-loss" && !existsSync("cancelled"))
        throw new Error("Previous check still running");
      const extension = join(FIXTURE, "worker.ts");
      return {
        args: [
          "--permission", "--allow-fs-read=" + join(PI_PACKAGE, "../.."),
          "--allow-fs-read=" + join(FIXTURE, "../worker.ts"),
          "--allow-fs-read=" + extension, "--allow-fs-read=" + cwd, "--allow-fs-write=" + cwd,
          join(PI_PACKAGE, "dist/bundle/cli.js"), "-e", extension, "--provider", "offline", "--model", "fixture",
          "--offline", "--no-context-files", "--no-extensions", "--no-skills", "--no-themes",
          "--no-approve", "--no-session", "--no-prompt-templates", "--no-mcp", "--no-builtin-tools",
          "--tools", "repo_list,repo_read,repo_edit,repo_test", "--mode", "json", "--print",
        ],
        env: { PATH: "/usr/bin:/bin", SCENARIO, ATTEMPT: String(attempt) },
      };
    },
    async check(files, signal) {
      if (SCENARIO === "public-failure") throw new Error("Public runner unavailable");
      if (SCENARIO === "public-timeout") {
        // Only the scripted fixture runs here. The public probe has no private test cases.
        const probe = spawn(process.execPath, ["--permission", "--input-type=module", "-e", files["cap.mjs"]], {
          env: {}, stdio: "ignore", signal, timeout: 500, killSignal: "SIGKILL",
        });
        let failure: Error | undefined;
        probe.on("error", (error) => { failure = error; });
        await new Promise<void>((resolve) => probe.once("close", () => resolve()));
        signal.throwIfAborted();
        if (failure) throw failure;
        if (!probe.killed || probe.signalCode !== "SIGKILL") throw new Error("Expected a public timeout");
        return "Public tests timed out. Revise the change before testing again.";
      }
      if (SCENARIO === "lost-reply") {
        // Leave the OS pipe closed before the parent can process the child's close event.
        const { pid } = JSON.parse(readFileSync("events", "utf8").split("\n")[0]);
        if (!Number.isSafeInteger(pid) || pid <= 1) throw new Error("No worker");
        process.kill(pid, "SIGKILL");
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
        return "Undeliverable";
      }
      if (SCENARIO.startsWith("check-")) await waitForAbort(signal);
      if (files["state.txt"] !== "ready") throw new Error("Public check missed the edit");
      writeFileSync("checked", files["state.txt"]);
      return "Public check passed";
    },
    async verify(files, signal) {
      if (SCENARIO.startsWith("multi") && files["state.txt"] !== "ready") return false;
      const source = files["cap.mjs"];
      const check = join(FIXTURE, "verify.mjs");
      const hash = createHash("sha256").update(source).digest("hex");
      const expected = JSON.stringify({ hash, results: [0, 0, 0, 1, 2.5, 4, 4, 4] });

      async function checkOnce(phase: "initial" | "replay") {
        const fault = phase === "replay" && (SCENARIO === "replay-failure" || SCENARIO === "replay-mismatch");
        const args = ["--permission", "--allow-fs-read=" + check, check];
        if (fault) args.push(SCENARIO);
        const verifier = spawn(process.execPath, args, {
          env: {}, timeout: 2000, killSignal: "SIGKILL", signal, stdio: ["pipe", "pipe", "ignore"],
        });
        let output = "";
        const completed = await new Promise<boolean>((resolve) => {
          let failed = false;
          verifier.on("error", () => { failed = true; });
          verifier.stdin.on("error", () => { failed = true; });
          verifier.stdout.on("data", (chunk) => { output += chunk; });
          verifier.once("close", (exit) => resolve(!failed && exit === 0));
          // Keep the verifier blocked on stdin until the driver requests cancellation.
          if (SCENARIO === "verify-stop") verifier.once("spawn", () => writeFileSync("checking", ""));
          else verifier.stdin.end(source);
        });
        if (SCENARIO === "verify-timeout" && verifier.killed && verifier.signalCode === "SIGKILL" && !signal.aborted)
          writeFileSync("timed-out", "independent");
        if (SCENARIO === "verify-stop" && signal.aborted && verifier.signalCode === "SIGKILL" &&
            !existsSync("closed.json")) writeFileSync("cancelled", "");

        // Grade outside the candidate process. A clean exit alone is not a pass.
        const matched = output === expected;
        const verdict = { pid: verifier.pid, hash, completed, matched };
        writeFileSync(phase + ".json", JSON.stringify(verdict), { flag: "wx" });
        return completed && matched;
      }

      if (!(await checkOnce("initial")) || signal.aborted) return false;
      if (!(await checkOnce("replay"))) return false;
      if (SCENARIO === "link") {
        renameSync("active/files.json", "same.json");
        symlinkSync("../same.json", "active/files.json");
      }
      if (SCENARIO === "extra") writeFileSync("active/extra", "outside scope");
      if (SCENARIO === "stop-at-verification") renameSync("active", "stop-requested");
      return true;
    },
  };
  if (SCENARIO === "reuse-config") config.requests = 1;
  const run = prepareShift(config);
  if (SCENARIO === "reuse-config") config.requests = 7;
  const controller = new AbortController();
  if (SCENARIO === "prestop") renameSync("active", "stop-requested");
  if (SCENARIO === "preabort") controller.abort();
  const timer = SCENARIO === "parent-abort" ? setInterval(() => {
    if (existsSync("events") && readFileSync("events", "utf8").includes('"edit"')) controller.abort();
  }, 10) : undefined;
  try {
    const outcome = await run(controller.signal);
    if (outcome !== JSON.parse(readFileSync("closed.json", "utf8")).outcome)
      throw new Error("Result differs from closure record");
  } catch (error) {
    if (SCENARIO !== "claimed" && SCENARIO !== "preabort") throw error;
    writeFileSync("blocked", String(error));
  } finally { clearInterval(timer); }
}
await parent();
