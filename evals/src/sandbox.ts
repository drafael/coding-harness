import { spawnSync } from "node:child_process";
import { mkdtempSync, realpathSync } from "node:fs";
import { join } from "node:path";
import type { Task } from "./cases.js";
import type { Workspace } from "./workspace.js";

// Do not grant the executor the CLI's environment, stdin, home or network.
function policy(cwd: string, command: string) {
  return `(version 1)(allow default)
 (deny network*)(deny file-write*)(deny process-exec)
 (allow process-exec (literal ${JSON.stringify(command)}))
 (deny file-read* (subpath "/Users") (subpath "/Volumes") (subpath "/private/var/folders") (subpath "/private/tmp"))
 (allow file-read-metadata (subpath "/private/var/folders"))
 (allow file-read* (subpath ${JSON.stringify(cwd)}))`;
}

function compilerArgs(task: Task, output: string | undefined) {
  if (output) {
    const sources = Object.hasOwn(task.files, "src/index.ts")
      ? ["src/index.ts"]
      : Object.keys(task.files).filter((file) => file.startsWith("src/") && file.endsWith(".ts"));
    return [
      "--ignoreConfig",
      "--singleThreaded",
      "--strict",
      "--skipLibCheck",
      "--typeRoots",
      realpathSync("node_modules/@types"),
      "--types",
      task.history?.repository === "immerjs/immer" ? "" : "node",
      "--module",
      "preserve",
      "--target",
      "es2024",
      "--rewriteRelativeImportExtensions",
      "--rootDir",
      "src",
      "--outDir",
      output,
      ...sources,
    ];
  }
  if (task.history)
    return [
      "--noEmit",
      "--project",
      "tsconfig.test.json",
      "--typeRoots",
      realpathSync("node_modules/@types"),
      "--erasableSyntaxOnly",
    ];
  return [
    "--ignoreConfig",
    "--noEmit",
    "--strict",
    "--allowImportingTsExtensions",
    "--module",
    "nodenext",
    "--target",
    "es2024",
    "--types",
    "",
    "--lib",
    "es2024",
    "--erasableSyntaxOnly",
    "--verbatimModuleSyntax",
    ...Object.keys(task.files).filter((f) => f.endsWith(".ts")),
  ];
}

// The pinned TypeScript 7 package ships a native compiler beside its library declarations.
export function compile({ cwd, dir }: Workspace, task: Task) {
  // Upstream packages use non-erasable TS. Only the native compiler may
  // write to this fresh sibling; candidate JS gets read-only access to it.
  const output = task.history?.repository ? mkdtempSync(join(dir, "compiled-")) : undefined;
  const emit = output ? `(allow file-read* file-write* (subpath ${JSON.stringify(output)}))` : "";
  const lib = realpathSync(
    `node_modules/@typescript/typescript-${process.platform}-${process.arch}/lib`,
  );
  const tsc = join(lib, "tsc");
  const types = task.history
    ? ["@types/node", "undici-types"].map((pkg) => realpathSync(join("node_modules", pkg)))
    : [];
  const libraries = [lib, ...types].map((path) => `(subpath ${JSON.stringify(path)})`).join(" ");
  // TypeScript checks the type root and its parent before opening declarations.
  const lookup = task.history
    ? `(allow file-read-metadata (subpath ${JSON.stringify(realpathSync("node_modules"))}))`
    : "";
  const run = spawnSync(
    "/usr/bin/sandbox-exec",
    [
      "-p",
      policy(cwd, tsc) + lookup + emit + `(allow file-read* ${libraries})`,
      tsc,
      ...compilerArgs(task, output),
    ],
    {
      cwd,
      env: {},
      timeout: 4000,
      killSignal: "SIGKILL",
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  if (run.error || (run.status !== 0 && !/error TS\d+:/.test(run.stdout)))
    throw Error("TypeScript compiler unavailable or interrupted");
  return { cwd: output ?? cwd, errors: run.status === 0 ? "" : run.stdout };
}

// Only failures attributable to the submitted program count against it.
// Spawn, timeout, signal and sandbox failures propagate to the trial boundary.
export class CandidateError extends Error {}

export function execute(
  cwd: string,
  source: string,
  { settings, canary, nodeTest }: { settings?: string; canary?: boolean; nodeTest?: boolean } = {},
) {
  const run = spawnSync(
    "/usr/bin/sandbox-exec",
    [
      "-p",
      policy(cwd, process.execPath),
      process.execPath,
      ...(canary ? [] : ["--permission", "--allow-fs-read=" + cwd, "--no-addons"]),
      // node:test isolation:none imports a file as main, incompatible with --input-type.
      ...(nodeTest ? [] : ["--input-type=module"]),
      "-e",
      source,
    ],
    {
      cwd,
      encoding: "utf8",
      timeout: 4000,
      killSignal: "SIGKILL",
      env: settings ? { SETTINGS: settings } : {},
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  if (run.error || run.status === null || run.signal || run.stderr.startsWith("sandbox-exec:"))
    throw Error("Executor unavailable: " + (run.error?.message ?? run.signal ?? "sandbox failed"), {
      cause: run.error,
    });
  if (run.status !== 0) throw new CandidateError("Executor failed: exit " + run.status);
  try {
    return JSON.parse(run.stdout) as unknown;
  } catch (cause) {
    throw new CandidateError("Executor failed: invalid JSON output", { cause });
  }
}
