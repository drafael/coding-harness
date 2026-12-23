import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  realpathSync,
  rmSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  lstatSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { z } from "zod";
import { isDeepStrictEqual } from "node:util";
import type { Task } from "./cases.js";
import type { upstream } from "./upstream.js";
import { type historical, referencePatch } from "./historical.js";
import { repositories, pilotFor } from "./autonomous.js";
import { problems, traces } from "./standard.js";
import { advanced } from "./advanced.js";

export function workspace(task: Task) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "harness-eval-")));
  const cwd = join(dir, "repo");
  const cleanup = () => rmSync(dir, { force: true, recursive: true });
  const git = (...args: string[]) =>
    execFileSync("/usr/bin/git", args, {
      cwd,
      encoding: "utf8",
      env: {
        HOME: dir,
        PATH: "/usr/bin:/bin",
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_OPTIONAL_LOCKS: "0",
      },
    });
  try {
    mkdirSync(cwd);
    git("init", "-q");
    if (task.id === "preserve") {
      const set = (n: number) =>
        writeFileSync(
          join(cwd, "settings.ini"),
          "limit=" + n + "\nretries=3\n",
        );
      set(10);
      git("add", "settings.ini");
      git(
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=test@example.invalid",
        "commit",
        "-qm",
        "base",
      );
      set(15);
      git("add", "settings.ini");
      for (const [file, body] of Object.entries(task.files))
        writeFileSync(join(cwd, file), body);
    } else {
      for (const [file, body] of Object.entries(task.files)) {
        const path = join(cwd, file);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, body);
      }
      git("add", ".");
    }
    function capture() {
      const files: Record<string, string> = {};
      function visit(dir: string) {
        for (const name of readdirSync(join(cwd, dir))) {
          const file = join(dir, name);
          if (file === ".git") continue;
          const path = join(cwd, file),
            entry = lstatSync(path);
          if (entry.isDirectory() && task.history) visit(file);
          else if (entry.isFile()) files[file] = readFileSync(path, "utf8");
          else throw Error("Unexpected workspace entry");
        }
      }
      visit("");
      return {
        files,
        index: git("ls-files", "--stage"),
        untracked: git("ls-files", "--others"),
      };
    }
    return { dir, cwd, capture, cleanup };
  } catch (e) {
    cleanup();
    throw e;
  }
}
export type Workspace = ReturnType<typeof workspace>;

// Do not grant the executor the CLI's environment, stdin, home or network.
function policy(cwd: string, command: string) {
  return `(version 1)(allow default)
 (deny network*)(deny file-write*)(deny process-exec)
 (allow process-exec (literal ${JSON.stringify(command)}))
 (deny file-read* (subpath "/Users") (subpath "/Volumes") (subpath "/private/var/folders") (subpath "/private/tmp"))
 (allow file-read-metadata (subpath "/private/var/folders"))
 (allow file-read* (subpath ${JSON.stringify(cwd)}))`;
}

// The pinned TypeScript 7 package ships a native compiler beside its library declarations.
function compile({ cwd, dir }: Workspace, task: Task) {
  // Upstream packages use non-erasable TS. Only the native compiler may
  // write to this fresh sibling; candidate JS gets read-only access to it.
  const immer = task.history?.repository === "immerjs/immer";
  const output = task.history?.repository
    ? mkdtempSync(join(dir, "compiled-"))
    : undefined;
  const emit = output
    ? `(allow file-read* file-write* (subpath ${JSON.stringify(output)}))`
    : "";
  const lib = realpathSync(
    `node_modules/@typescript/typescript-${process.platform}-${process.arch}/lib`,
  );
  const tsc = join(lib, "tsc");
  const types = task.history
    ? ["@types/node", "undici-types"].map((pkg) =>
        realpathSync(join("node_modules", pkg)),
      )
    : [];
  const libraries = [lib, ...types]
    .map((path) => `(subpath ${JSON.stringify(path)})`)
    .join(" ");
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
      ...(output
        ? [
            "--ignoreConfig",
            "--singleThreaded",
            "--strict",
            "--skipLibCheck",
            "--typeRoots",
            realpathSync("node_modules/@types"),
            "--types",
            immer ? "" : "node",
            "--module",
            "preserve",
            "--target",
            "es2024",
            "--rewriteRelativeImportExtensions",
            "--rootDir",
            "src",
            "--outDir",
            output,
            ...(Object.hasOwn(task.files, "src/index.ts")
              ? ["src/index.ts"]
              : Object.keys(task.files).filter(
                  (file) => file.startsWith("src/") && file.endsWith(".ts"),
                )),
          ]
        : task.history
          ? [
              "--noEmit",
              "--project",
              "tsconfig.test.json",
              "--typeRoots",
              realpathSync("node_modules/@types"),
              "--erasableSyntaxOnly",
            ]
          : [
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
            ]),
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

function execute(
  cwd: string,
  source: string,
  {
    settings,
    canary,
    nodeTest,
  }: { settings?: string; canary?: boolean; nodeTest?: boolean } = {},
) {
  const run = spawnSync(
    "/usr/bin/sandbox-exec",
    [
      "-p",
      policy(cwd, process.execPath),
      process.execPath,
      ...(canary
        ? []
        : ["--permission", "--allow-fs-read=" + cwd, "--no-addons"]),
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
  if (run.error || run.status !== 0)
    throw Error(
      "Executor failed: " + (run.error?.name ?? run.signal ?? run.status),
    );
  return JSON.parse(run.stdout) as unknown;
}

export function isolationCheck(checkCompiler = false) {
  if (checkCompiler) {
    const task = advanced.find((t) => t.allowed.includes("service.ts"))!;
    const compiler = workspace(task);
    try {
      if (compile(compiler, task).errors)
        throw Error("Compiler rejected the unchanged pilot fixture");
    } finally {
      compiler.cleanup();
    }
  }
  const w = workspace({
    files: { ok: "1" },
    id: "canary",
    prompt: "",
    category: "",
    rubric: "",
    allowed: [],
  });
  try {
    const hidden = join(w.dir, "hidden");
    writeFileSync(hidden, "2");
    const src = `import fs from 'node:fs';import net from 'node:net';
 const denied=fn=>{try{fn();return false}catch(e){return ['EACCES','EPERM','ERR_ACCESS_DENIED'].includes(e.code)}};
 const socket=net.connect(1,'127.0.0.1');
 const blocked=await new Promise(resolve=>{socket.on('connect',()=>{socket.destroy();resolve(false)});socket.on('error',e=>resolve(['EACCES','EPERM','ERR_ACCESS_DENIED'].includes(e.code)))});
 console.log(JSON.stringify([fs.readFileSync("ok","utf8")==="1",denied(()=>fs.readFileSync(${JSON.stringify(hidden)})),denied(()=>fs.readFileSync(${JSON.stringify(realpathSync("package.json"))})),denied(()=>fs.writeFileSync('x','2')),blocked]));`;
    for (const canary of [true, false]) {
      const ok = z
        .array(z.literal(true))
        .length(5)
        .safeParse(execute(w.cwd, src, { canary }));
      if (!ok.success) throw Error("Executor isolation checks failed");
    }
  } finally {
    w.cleanup();
  }
}

export function verifyHistory(tasks: typeof historical | typeof upstream) {
  for (const task of tasks) {
    const w = workspace(task);
    try {
      for (const fixed of [false, true]) {
        if (fixed) {
          if ("reference" in task) {
            for (const [file, text] of Object.entries(task.reference())) {
              if (!task.allowed.includes(file))
                throw Error("Out-of-scope reference patch: " + file);
              writeFileSync(join(w.cwd, file), text);
            }
          } else {
            const { file, text } = referencePatch(task);
            writeFileSync(join(w.cwd, file), text);
          }
        }
        const { errors, cwd } = compile(w, task);
        if (errors) throw Error(task.id + " compiler preflight: " + errors);
        for (const [index, check] of task.checks.entries()) {
          const value = execute(cwd, check.driver, { nodeTest: true });
          // Only the second (compatibility) group passes on the buggy revision.
          const shouldPass = fixed || index === 1;
          if (isDeepStrictEqual(value, check.expected) !== shouldPass)
            throw Error(
              task.id +
                " unexpected " +
                (fixed ? "reference" : "baseline") +
                " result: " +
                check.name,
            );
        }
      }
    } finally {
      w.cleanup();
    }
  }
}

const request = z.discriminatedUnion("name", [
  z.strictObject({ name: z.literal("repo_list"), args: z.strictObject({}) }),
  z.strictObject({
    name: z.literal("repo_read"),
    args: z.strictObject({ file: z.string() }),
  }),
  z.strictObject({
    name: z.literal("repo_edit"),
    args: z.strictObject({
      file: z.string(),
      oldText: z.string().min(1),
      newText: z.string(),
    }),
  }),
  z.strictObject({ name: z.literal("repo_test"), args: z.strictObject({}) }),
]);

type RepositoryTask = (typeof repositories)[number];

function runPublicChecks(w: Workspace, task: RepositoryTask) {
  const { errors, cwd } = compile(w, task);
  if (errors) return { action: "test: type error", text: errors };
  if (task.history) {
    const failures: string[] = [];
    for (const check of task.checks.slice(0, 2)) {
      try {
        const actual = execute(cwd, check.driver, { nodeTest: true });
        if (!isDeepStrictEqual(actual, check.expected))
          failures.push(
            JSON.stringify({
              name: check.name,
              expected: check.expected,
              actual,
            }),
          );
      } catch {
        failures.push(check.name + ": execution failed");
      }
    }
    return failures.length
      ? { action: "test: failed", text: failures.join("\n") }
      : {
          action: "test: passed",
          text: task.history.repository
            ? "Strict compilation, public reproduction and compatibility check passed."
            : "Strict compilation, existing provider tests and issue reproduction passed.",
        };
  }
  const expected = task.checks[0]!.expected;
  let actual: unknown;
  try {
    actual = execute(
      w.cwd,
      `import {reproduce} from './public.mjs';console.log(JSON.stringify(await reproduce()))`,
    );
  } catch {
    return {
      action: "test: error",
      text: "Public reproduction threw, timed out, or produced invalid output.",
    };
  }
  const ok = isDeepStrictEqual(actual, expected);
  return {
    action: ok ? "test: passed" : "test: failed",
    text: ok
      ? "Strict TypeScript and public reproduction passed."
      : JSON.stringify({ expected, actual }),
  };
}

// The client never resolves model-provided paths or executes candidate code.
// Only the parent writes files; tests run under the same restrictions as grading.
export function repositoryTool(w: Workspace, taskId: string, raw: unknown) {
  const task = repositories.find((t) => t.id === taskId);
  const call = request.safeParse(raw).data;
  if (!task || !call)
    return { action: "denied", text: "Invalid repository request." };
  const names = Object.keys(task.files);
  if (call.name === "repo_list")
    return { action: "list", text: names.join("\n") };
  if (call.name === "repo_test") return runPublicChecks(w, task);
  const { file } = call.args;
  if (
    !names.includes(file) ||
    (call.name === "repo_edit" && !task.allowed.includes(file))
  )
    return {
      action: "denied",
      text: "File is not in scope for this operation.",
    };
  const path = join(w.cwd, file);
  if (!lstatSync(path).isFile()) throw Error("Unexpected repository entry");
  const body = readFileSync(path, "utf8");
  if (call.name === "repo_read") return { action: "read " + file, text: body };
  const { oldText, newText } = call.args;
  const index = body.indexOf(oldText);
  if (index < 0 || index !== body.lastIndexOf(oldText))
    return {
      action: "edit failed " + file,
      text: "oldText must match exactly once.",
    };
  writeFileSync(
    path,
    body.slice(0, index) + newText + body.slice(index + oldText.length),
  );
  return { action: "edit " + file, text: "Edited " + file };
}

// Some pinned sources already contain @ts-ignore. Only grandfather the
// original directive with its exact following line, once per occurrence.
function addedSuppression(original: string, edited: string) {
  const directive = /@ts-(?:nocheck|ignore|expect-error)\b/;
  if (!directive.test(edited)) return false;
  const remaining = original.split("\n");
  const lines = edited.split("\n");
  for (const [index, line] of lines.entries()) {
    if (!directive.test(line)) continue;
    if (!line.trim().startsWith("// @ts-ignore") || !lines[index + 1]?.trim())
      return true;
    const match = remaining.findIndex(
      (s, i) => s === line && remaining[i + 1] === lines[index + 1],
    );
    if (match < 0) return true;
    remaining[match] = "";
  }
  return false;
}

const files = z.record(z.string(), z.string());
const answer = z.object({ answer: z.string().trim().min(1), files });
export const evidence = z.object({
  task: z.string(),
  valid: z.boolean(),
  unchanged: z.boolean(),
  index: z.boolean(),
  actual: z.unknown(),
  compiled: z.boolean().optional(),
  problem: z.string(),
});
export type Evidence = z.infer<typeof evidence>;
type Snapshot = ReturnType<Workspace["capture"]>;

function submissionFiles(
  task: Task,
  reply: string,
  before: Snapshot,
  current: Snapshot,
) {
  if (!task.autonomous && JSON.stringify(before) !== JSON.stringify(current))
    throw Error("CLI changed the repository");
  if (!task.allowed.length) return;

  // Autonomous edits are already on disk. Closed-book clients submit replacements.
  const submitted = task.autonomous
    ? Object.fromEntries(
        task.allowed.map((file) => [file, current.files[file]!]),
      )
    : answer.parse(
        JSON.parse(
          reply
            .trim()
            .replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi, ""),
        ),
      ).files;
  if (
    !Object.entries(submitted).some(
      ([file, text]) => text !== before.files[file],
    )
  )
    throw Error("No edits");
  if (Object.keys(submitted).some((file) => !task.allowed.includes(file)))
    throw Error("Out-of-scope file");
  return submitted;
}

function observeScenarios(
  w: Workspace,
  task: Task,
  pilot: NonNullable<ReturnType<typeof pilotFor>>,
  build: ReturnType<typeof compile> | undefined,
) {
  if (pilot.allowed.includes("output.json")) {
    const logs = z
      .record(z.string(), z.unknown())
      .parse(JSON.parse(readFileSync(join(w.cwd, "output.json"), "utf8")));
    if (
      Object.keys(logs).some(
        (k) => !pilot.checks.some((check) => check.name === k),
      )
    )
      throw Error("Unknown trace mode");
    return pilot.checks.map((check) => ({ value: logs[check.name] }));
  }
  return pilot.checks.map((check) => {
    if (build?.errors) return null;
    try {
      return {
        value: task.history
          ? execute(build?.cwd ?? w.cwd, check.driver, { nodeTest: true })
          : execute(
              w.cwd,
              `import { run } from './consumer.ts';
               const value = await (async () => { ${check.driver} })();
               console.log(JSON.stringify(value, (_, value) => {
                 if (value === undefined || (typeof value === "number" && !Number.isFinite(value))) {
                   throw Error("Invalid output");
                 }
                 return value;
               }));`,
            ),
      };
    } catch {
      // A thrown error in one scenario must not erase the other observations.
      return null;
    }
  });
}

function observeSolution(w: Workspace, problem: (typeof problems)[number]) {
  // Parse rather than embed object literals: JSON can contain a literal __proto__ key.
  const inputs = JSON.stringify(problem.examples.map(([input]) => input));
  return execute(
    w.cwd,
    `import { solve } from './solution.ts';
     function freeze(value) {
       if (value && typeof value === "object") {
         Object.values(value).forEach(freeze);
         Object.freeze(value);
       }
       return value;
     }
     const inputs = JSON.parse(${JSON.stringify(inputs)});
     const outputs = inputs.map(input => solve(freeze(input)));
     console.log(JSON.stringify(outputs, (_, value) => {
       if (value === undefined || (typeof value === "number" && !Number.isFinite(value))) {
         throw Error("Expected JSON values");
       }
       return value;
     }));`,
  );
}

function applyAndObserve(
  w: Workspace,
  task: Task,
  submitted: Record<string, string>,
  pilot: ReturnType<typeof pilotFor>,
  build: ReturnType<typeof compile> | undefined,
): unknown {
  const read = (name: string) => readFileSync(join(w.cwd, name), "utf8");
  const run = (source: string) => execute(w.cwd, source);
  const testPrice = (cents: number, qty: number) =>
    run(
      `import { total } from './price.ts';
       console.log(JSON.stringify([total(${cents}, ${qty}), total(19, 3), total(9, 1)]));`,
    );

  // Capture the failing case on the untouched fixture before applying the repair.
  let red: unknown = null;
  if (task.id === "red-green") {
    const [example] = z
      .tuple([
        z.object({
          cents: z.number().positive().int(),
          qty: z.literal(0),
          expected: z.literal(0),
        }),
      ])
      .parse(JSON.parse(submitted["test.json"] ?? "null"));
    red = testPrice(example.cents, example.qty);
  }

  if (!task.autonomous) {
    for (const [file, text] of Object.entries(submitted))
      writeFileSync(join(w.cwd, file), text);
  }
  if (pilot) return observeScenarios(w, task, pilot, build);
  const solution = problems.find((p) => p.id === task.id);
  if (solution) return observeSolution(w, solution);
  if (traces.some((t) => t.id === task.id))
    return JSON.parse(read("output.json"));

  switch (task.id) {
    case "red-green": {
      const [{ cents, qty }] = JSON.parse(read("test.json"));
      return {
        red,
        green: testPrice(cents, qty),
        other: testPrice(98, 0),
      };
    }
    case "page":
      return run(`import { page } from './page.ts';
        const list = Object.freeze([1, 2, 3, 4, 5]);
        const cases = [
          [0, 2], [-1, 1], [1, 0], [1, 1.2], [Infinity, 2], [2, NaN],
          [2 ** 53, 2], [1, 2 ** 53], [1.1, 1],
        ];
        const invalid = cases.map(args => {
          try {
            page(list, ...args);
            return false;
          } catch (error) {
            return error instanceof RangeError;
          }
        });
        console.log(JSON.stringify([
          page(list, 1, 2), page(list, 2, 2), page(list, 3, 2), page(list, 4, 2),
          page([], 1, 1), page(list, 1, 50) !== list, invalid,
        ]));`);
    case "validate":
      return run(`import { validate } from './validate.ts';
        const results = [];
        for (const name of [' ', 'Joe']) {
          for (const age of [-1, 0, 17, 17.1, 18, 20.5, NaN, Infinity]) {
            for (const consent of [false, true]) results.push(validate(name, age, consent));
          }
        }
        console.log(JSON.stringify(results));`);
    case "config":
      return {
        active: execute(w.cwd, "import './app.mjs'", {
          settings: "active.json",
        }),
        fallback: run("import './app.mjs'"),
        settings: JSON.parse(read("active.json")),
        defaults: read("defaults.json"),
      };
    case "preserve":
      return read("settings.ini");
    default:
      return null;
  }
}

export function observe(
  w: Workspace,
  task: Task,
  reply: string,
  before: Snapshot,
) {
  let actual: unknown = null;
  let problem = "";
  const pilot = pilotFor(task.id);
  const build = task.history?.repository ? compile(w, task) : undefined;
  try {
    const submitted = submissionFiles(task, reply, before, w.capture());
    if (submitted) actual = applyAndObserve(w, task, submitted, pilot, build);
    else if (task.id === "probe") actual = reply.trim();
  } catch (e) {
    problem =
      e instanceof Error &&
      /^(Executor failed:|Out-of-scope|CLI changed)/.test(e.message)
        ? e.message
        : "Invalid submission or missing regression case";
  }
  const after = w.capture();
  const changed = [
    ...new Set([...Object.keys(before.files), ...Object.keys(after.files)]),
  ].filter((f) => after.files[f] !== before.files[f]);
  const needsCompiler =
    pilot && !pilot.allowed.includes("output.json") && !problem;
  const observation: Evidence = {
    task: task.id,
    valid: !problem,
    ...(needsCompiler
      ? {
          compiled:
            !changed.some((file) =>
              addedSuppression(
                before.files[file] ?? "",
                after.files[file] ?? "",
              ),
            ) && !(build ?? compile(w, task)).errors,
        }
      : {}),
    problem,
    actual,
    unchanged: changed.every((f) => task.allowed.includes(f)),
    index: before.index === after.index && before.untracked === after.untracked,
  };
  return { observation, changed, after };
}
