// Offline text assignments only. The trusted caller owns approval and the run directory.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { prepareShift } from "./supervisor.ts";
import { isolate, platformFiles, temporary, validRoot } from "../platform.ts";

const usage = "Usage: PI_PACKAGE=/trusted/pi node launch.ts check DIR < task.json\n" +
  "       PI_PACKAGE=/trusted/pi node launch.ts run DIR SHA256 < task.json";
const hash = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function texts(value: unknown): value is Record<string, string> {
  return object(value) && Object.entries(value).every(([key, text]) => key.trim() && typeof text === "string");
}

function positive(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) throw new Error("Invalid limit");
  return value;
}

function parse(input: unknown) {
  const fields = ["mode", "prompt", "deadline", "requests", "attempts", "attemptMs", "turns", "tools",
    "files", "editable", "proposed", "expected"];
  if (!object(input) || input.mode !== "pi-offline" || Object.keys(input).some(key => !fields.includes(key)))
    throw new Error("Expected a pi-offline assignment with only the documented fields");
  const { prompt, files, editable, proposed, expected, attempts } = input;
  if (typeof prompt !== "string" || !prompt.trim() || prompt.startsWith("-") || prompt.includes("\0"))
    throw new Error("Invalid prompt");
  if (!texts(files) || !texts(proposed) || !texts(expected) || !Array.isArray(editable) || !editable.length ||
      !editable.every((key: unknown): key is string => typeof key === "string" && Object.hasOwn(files, key) &&
        !!files[key] && Object.hasOwn(expected, key) && Object.hasOwn(proposed, key)) ||
      new Set(editable).size !== editable.length || Object.keys(expected).length !== editable.length ||
      Object.keys(proposed).length !== editable.length || editable.every(key => files[key] === expected[key]))
    throw new Error("Provide proposed and expected text for exactly the editable keys and a defective baseline");
  if (attempts !== 1 && attempts !== 2) throw new Error("Invalid attempts");
  const deadline = positive(input.deadline);
  const requests = positive(input.requests), turns = positive(input.turns), tools = positive(input.tools);
  const edits = editable.filter(key => files[key] !== proposed[key]).length;
  if (deadline <= Date.now() || Math.min(requests, turns) < edits + 2 || tools < edits + 1)
    throw new Error("Expired or insufficient limits for edits, public check and final answer");
  return { prompt, files, editable, proposed, expected, deadline, attempts, requests, turns, tools,
    attemptMs: positive(input.attemptMs) } as const;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--help") return console.log(usage);
  const [command, directory, approved] = args;
  if (!(command === "check" && args.length === 2 || command === "run" && args.length === 3)) throw new Error(usage);
  if (!validRoot(directory) || existsSync(directory)) throw new Error("Use a new directory under " + temporary);
  if (!process.version.startsWith("v26.") || !process.execve || !process.env.PI_PACKAGE)
    throw new Error("Requires Node 26 and PI_PACKAGE");
  const pi = realpathSync(process.env.PI_PACKAGE);
  const pkg: unknown = JSON.parse(readFileSync(join(pi, "package.json"), "utf8"));
  const cli = join(pi, "dist/bundle/cli.js");
  if (!pi.endsWith("/node_modules/@earendil-works/pi-coding-agent") || !object(pkg) ||
      pkg.name !== "@earendil-works/pi-coding-agent" || pkg.version !== "1.12.0" || !existsSync(cli))
    throw new Error("Requires the trusted Pi 1.12.0 package");

  // Replace this process rather than leave an unsupervised child behind. Preserve stdin, not the caller's environment.
  if (process.platform === "darwin" && command === "run" && process.env.SHIFT_OFFLINE_PARENT !== String(process.pid)) {
    const profile = `(version 1)(allow default)(deny network*)(deny file-write*)
      (allow file-write* (subpath "${directory}") (literal "/dev/null"))`;
    process.execve("/usr/bin/sandbox-exec", ["sandbox-exec", "-p", profile, process.execPath, import.meta.filename, ...args],
      { PI_PACKAGE: pi, SHIFT_OFFLINE_PARENT: String(process.pid), PATH: "/usr/bin:/bin" });
  }
  const bytes = readFileSync(0);
  const task = parse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)));
  const { expected, proposed, ...shift } = task;
  const { files, editable } = shift;
  const extension = join(import.meta.dirname, "offline.ts");
  const worker = join(import.meta.dirname, "worker.ts");
  const sources = [import.meta.filename, join(import.meta.dirname, "supervisor.ts"), extension, worker, cli, ...platformFiles];
  const digest = hash(JSON.stringify([directory, process.execPath, process.version, pi, hash(bytes),
    ...sources.map(path => hash(readFileSync(path)))]));
  if (command === "check") return console.log(digest);
  if (approved !== digest) throw new Error("Assignment, runtime or destination changed");
  if (Date.now() >= shift.deadline) throw new Error("Expired assignment");

  mkdirSync(directory, { mode: 0o700 });
  const active = join(directory, "active");
  mkdirSync(active, { mode: 0o700 });
  const checkpoint = join(active, "files.json");
  writeFileSync(checkpoint, JSON.stringify(files), { flag: "wx", mode: 0o600 });
  writeFileSync(join(directory, "input.sha256"), digest, { flag: "wx" });
  const run = prepareShift({
    ...shift, directory,
    worker(cwd) {
      // Generate only outstanding replacements from the parent's reconciled snapshot.
      const current: unknown = JSON.parse(readFileSync(checkpoint, "utf8"));
      if (!texts(current)) throw new Error("Invalid checkpoint");
      const edits = editable.filter(key => current[key] !== proposed[key]).map(file =>
        ({ file, oldText: files[file], newText: proposed[file] }));
      writeFileSync(join(cwd, "edits.json"), JSON.stringify(edits), { flag: "wx" });
      mkdirSync(join(cwd, ".git"));
      return {
        args: ["--permission", "--allow-fs-read=" + join(pi, "../.."), "--allow-fs-read=" + extension,
          "--allow-fs-read=" + worker, "--allow-fs-read=" + cwd, "--allow-fs-write=" + cwd,
          cli, "-e", extension, "--provider", "offline", "--model", "fixture", "--offline", "--no-context-files",
          "--no-extensions", "--no-skills", "--no-themes", "--no-approve", "--no-session", "--no-prompt-templates",
          "--no-mcp", "--no-builtin-tools", "--tools", "repo_list,repo_read,repo_edit,repo_test", "--mode", "json", "--print"],
        env: { PATH: "/usr/bin:/bin" },
        sandbox: process.platform === "linux"
          ? isolate("", { read: [join(pi, "../.."), extension, worker], write: [cwd] }, process.execPath)
          : undefined,
      };
    },
    async check(candidate) {
      return editable.every(key => candidate[key] === proposed[key]) ? "Applied" : "Incomplete edits";
    },
    async verify(candidate, signal) {
      const captured = Buffer.from(JSON.stringify(candidate));
      for (const phase of ["initial", "replay"]) {
        const snapshot = await readFile(checkpoint, { signal });
        const passed = snapshot.equals(captured) && snapshot.equals(Buffer.from(JSON.stringify({ ...files, ...expected })));
        writeFileSync(join(directory, phase + ".json"), JSON.stringify({ passed, hash: hash(snapshot) }), { flag: "wx" });
        if (!passed) return false;
      }
      return true;
    },
  });
  const controller = new AbortController();
  const cancel = () => controller.abort();
  process.on("SIGINT", cancel);
  process.on("SIGTERM", cancel);
  const outcome = await run(controller.signal);
  console.log(outcome);
  if (outcome !== "awaiting review") process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error && error.constructor === Error ? error.message : "Offline launcher failed; check inputs and closure records");
  process.exitCode = 1;
});
