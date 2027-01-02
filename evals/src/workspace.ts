import { execFileSync } from "node:child_process";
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
import { script } from "./assets.js";
import type { Task } from "./cases.js";
import { compile, execute } from "./sandbox.js";

function captureFiles(cwd: string, nested: boolean) {
  const files: Record<string, string> = {};
  function visit(dir: string) {
    for (const name of readdirSync(join(cwd, dir))) {
      const file = join(dir, name);
      if (file === ".git") continue;
      const path = join(cwd, file);
      const entry = lstatSync(path);
      if (entry.isDirectory() && nested) visit(file);
      else if (entry.isFile()) files[file] = readFileSync(path, "utf8");
      else throw Error("Unexpected workspace entry");
    }
  }
  visit("");
  return files;
}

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
        writeFileSync(join(cwd, "settings.ini"), "limit=" + n + "\nretries=3\n");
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
    }
    for (const [file, body] of Object.entries(task.files)) {
      const path = join(cwd, file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, body);
    }
    // The preserve task starts with deliberately different index and working copies.
    if (task.id !== "preserve") git("add", ".");
    function capture() {
      return {
        files: captureFiles(cwd, Boolean(task.history)),
        index: git("ls-files", "--stage"),
        untracked: git("ls-files", "--others"),
      };
    }
    return { dir, cwd, capture, task, [Symbol.dispose]: cleanup };
  } catch (e) {
    cleanup();
    throw e;
  }
}
export type Workspace = ReturnType<typeof workspace>;

export function isolationCheck(task?: Task) {
  if (task) {
    using compiler = workspace(task);
    if (compile(compiler).errors) {
      throw new Error("Compiler rejected the unchanged pilot fixture");
    }
  }
  using w = workspace({
    files: { ok: "1" },
    kind: "probe",
    id: "canary",
    prompt: "",
    category: "",
    rubric: "",
    allowed: [],
  });
  const hidden = join(w.dir, "hidden");
  writeFileSync(hidden, "2");
  const src = script("executors/isolation.mjs", {
    HIDDEN: JSON.stringify(hidden),
    PACKAGE: JSON.stringify(realpathSync("package.json")),
  });
  for (const canary of [true, false]) {
    const ok = z
      .array(z.literal(true))
      .length(5)
      .safeParse(execute(w.cwd, src, { canary }));
    if (!ok.success) throw Error("Executor isolation checks failed");
  }
}
