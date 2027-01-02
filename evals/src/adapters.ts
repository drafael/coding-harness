import { execFileSync, spawn } from "node:child_process";
import { hash } from "node:crypto";
import { existsSync, globSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { z } from "zod";
import { script } from "./assets.js";
import { stream } from "./client-events.js";
import { digest, type Harness, providerFor, type Telemetry, type Trial } from "./model.js";
import { toolNames } from "./pi-tools.js";
import { repositoryTool } from "./repository-tools.js";
import type { Workspace } from "./workspace.js";

const piDir = join(homedir(), ".pi/agent");
const codexDir = join(homedir(), ".codex");

function codexExecutable() {
  const binary = realpathSync(
    execFileSync("/usr/bin/which", ["codex"], { encoding: "utf8" }).trim(),
  );
  if (!binary.endsWith(".js")) return binary;
  const matches = globSync(
    join(dirname(binary), "../node_modules/@openai/codex-darwin-*/vendor/*/bin/codex"),
  );
  const [native] = matches;
  if (!native || matches.length !== 1) throw new Error("Need one native Codex executable");
  return realpathSync(native);
}

function piEntryPoint() {
  const version = readFileSync(join(piDir, "install/current-version"), "utf8").trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Unknown managed Pi version");
  return realpathSync(join(piDir, "install/releases", version, "node_modules/.bin/pi"));
}

function resolveClient(harness: Harness) {
  const { exe, cli } =
    harness === "pi"
      ? { exe: process.execPath, cli: [piEntryPoint()] }
      : { exe: codexExecutable(), cli: [] };
  // Pin the managed Pi entry point or native Codex binary without storing local paths.
  const sha256 = hash("sha256", readFileSync(cli[0] ?? exe));
  return { exe, cli, identity: digest(JSON.stringify([exe, cli, sha256])) };
}

const catalog = z.object({
  models: z.array(
    z.object({
      slug: z.string(),
      supported_reasoning_levels: z.array(z.object({ effort: z.string() })),
    }),
  ),
});

// Pi lists model IDs but not the supported effort levels.
function piModels(listing: string) {
  const models: Record<string, string[] | null> = {};
  for (const line of listing.split("\n")) {
    const [provider, id] = line.trim().split(/\s+/);
    if (provider === "openai-codex" && id?.startsWith("gpt-6")) models[id] = null;
  }
  return models;
}

function codexModels() {
  const models: Record<string, string[] | null> = {};
  const path = join(codexDir, "models_cache.json");
  if (!existsSync(path)) return models;
  const cached = catalog.parse(JSON.parse(readFileSync(path, "utf8")));
  for (const model of cached.models) {
    if (model.slug.startsWith("gpt-6")) {
      models[model.slug] = model.supported_reasoning_levels.map((level) => level.effort);
    }
  }
  return models;
}

export function inspect(harness: Harness, autonomous = false) {
  const { exe, cli, identity } = resolveClient(harness);
  const read = (...args: string[]) =>
    execFileSync(exe, [...cli, ...args], {
      encoding: "utf8",
      timeout: 10000,
      stdio: ["ignore", "pipe", "pipe"],
    });
  const version = read("--version").trim();
  const flags = read(
    ...(harness === "pi"
      ? ["--offline", "--no-extensions", "--no-mcp", "--no-context-files", "--no-skills", "--help"]
      : ["exec", "--help"]),
  );
  const required =
    harness === "pi"
      ? [
          "--no-tools",
          ...(autonomous ? ["--tools", "--extension", "--no-builtin-tools"] : []),
          "--no-session",
          "--no-mcp",
          "--no-extensions",
          "--thinking",
          "--offline",
        ]
      : ["--ignore-user-config", "--no-subagents", "--ephemeral", "--json", "--sandbox"];
  if (required.some((flag) => !flags.includes(flag))) {
    throw new Error(harness + " missing required options");
  }
  const models =
    harness === "pi"
      ? piModels(
          read("--offline", "--no-mcp", "--no-extensions", "--no-skills", "--list-models", "gpt-6"),
        )
      : codexModels();
  return {
    version,
    identity,
    models,
    provider: providerFor(harness),
    authFile: existsSync(join(harness === "pi" ? piDir : codexDir, "auth.json")),
  };
}

// These trusted clients can authenticate. No candidate shell, MCP, plugins or delegated tools.
// Only the named CLI executable can start. Generated source never runs inside this boundary.
function clientSandbox(
  harness: Harness,
  work: Workspace,
  exe: string,
  turns: number | undefined,
  bridgeSource: string,
) {
  const pi = harness === "pi";
  const config = pi ? piDir : codexDir;
  const q = (p: string) => JSON.stringify(p);
  const policy = (executable: string) => `(version 1)(allow default)
 (deny process-exec)(allow process-exec (literal ${q(executable)}))
 (deny file-read* (subpath "/Users") (subpath "/Volumes") (subpath "/private/var/folders") (subpath "/private/tmp"))
 (allow file-read-metadata (subpath "/private/var/folders") (subpath "/Users"))
 (allow file-read* (subpath ${q(work.dir)}) (subpath ${q(config)}) ${pi ? "" : "(subpath " + q(dirname(exe)) + ")"})
 (deny file-write*)(allow file-write* (subpath ${q(work.dir)}) (literal "/dev/null") (subpath ${q(config)}))
 (deny file-write* (subpath ${q(work.cwd)}))`;
  const bridge = join(work.dir, "pi-tools.mjs");
  if (turns) {
    if (!pi) throw new Error("Autonomous tools require Pi");
    writeFileSync(bridge, bridgeSource, { flag: "wx" });
  }
  const env = {
    ...(turns ? { HARNESS_TURNS: String(turns) } : {}),
    HOME: work.dir,
    TMPDIR: work.dir,
    LANG: "en_US.UTF-8",
    PATH: "/usr/bin:/bin:/opt/homebrew/bin",
    CODEX_HOME: codexDir,
    PI_CODING_AGENT_DIR: piDir,
    NO_COLOR: "1",
  };
  // The probe changes only the executable, not the client's file grants.
  const command = (executable: string, ...args: string[]) => [
    "-p",
    policy(executable),
    executable,
    ...args,
  ];
  return { env, bridge, command };
}

function clientArgs({ harness, model, provider, effort, turns }: Trial, bridge: string) {
  if (harness === "pi") {
    return [
      "--offline",
      ...(turns
        ? ["--no-builtin-tools", "--tools", toolNames.join(","), "--extension", bridge]
        : ["--no-tools"]),
      "--no-extensions",
      "--no-skills",
      "--no-context-files",
      "--no-mcp",
      "--no-prompt-templates",
      "--no-themes",
      "--no-approve",
      "--no-session",
      "--mode",
      "json",
      "--print",
      "--provider",
      provider,
      "--model",
      model,
      "--thinking",
      effort,
    ];
  }
  return [
    "exec",
    "--json",
    "--ephemeral",
    "--ignore-user-config",
    "--ignore-rules",
    "--no-subagents",
    "--sandbox",
    "read-only",
    "--model",
    model,
    "-c",
    `model_reasoning_effort="${effort}"`,
    "-c",
    'web_search="disabled"',
    "-c",
    'model_provider="openai"',
    ...[
      "shell_tool",
      "unified_exec",
      "multi_agent",
      "plugins",
      "hooks",
      "view_image",
      "image_generation",
      "code_mode_host",
      "shell_snapshot",
    ].flatMap((feature) => ["--disable", feature]),
    "--enable",
    "skip_host_skill_discovery",
    "-",
  ];
}

export function checkClient(harness: Harness, work: Workspace) {
  const { exe, cli } = resolveClient(harness);
  const turns = work.task.autonomous ? 1 : undefined;
  const { env, command } = clientSandbox(
    harness,
    work,
    exe,
    turns,
    turns ? readFileSync("dist/pi-tools.js", "utf8") : "",
  );
  const code = script("executors/client.cjs", {
    GRADER: JSON.stringify(realpathSync("grader/acceptance.test.ts")),
  });
  const options = { cwd: work.cwd, env, timeout: 10000, encoding: "utf8" } as const;
  execFileSync("/usr/bin/sandbox-exec", command(process.execPath, "-e", code), options);
  const version = execFileSync("/usr/bin/sandbox-exec", command(exe, ...cli, "--version"), options);
  if (!version.trim()) throw new Error("Sandboxed CLI failed to start");
}

export function prepareClient(harness: Harness, identity: string, bridgeSource: string) {
  const command = resolveClient(harness);
  if (command.identity !== identity) {
    throw new Error("CLI changed. Stopped before sending the next prompt.");
  }
  return runClient.bind(null, command, bridgeSource);
}

async function runClient(
  { exe, cli }: ReturnType<typeof resolveClient>,
  bridgeSource: string,
  trial: Trial,
  work: Workspace,
  prompt: string,
  seconds: number,
  signal: AbortSignal,
): Promise<Telemetry> {
  const { harness, turns } = trial;
  const { env, bridge, command } = clientSandbox(harness, work, exe, turns, bridgeSource);
  const argv = command(exe, ...cli, ...clientArgs(trial, bridge));
  const parser = stream(harness, Boolean(turns));
  const start = performance.now();
  const child = spawn("/usr/bin/sandbox-exec", argv, {
    cwd: work.cwd,
    env,
    detached: true,
    stdio: turns ? ["pipe", "pipe", "pipe", "ipc"] : ["pipe", "pipe", "pipe"],
  });
  let stderr = "";
  type StopReason = "interrupted" | "timeout" | "infrastructure-error";
  let stop: StopReason | undefined;
  const kill = (why: StopReason) => {
    stop = why;
    if (!child.pid) return;
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      // The process may have exited while the stop request was in flight.
    }
  };
  const abort = () => kill("interrupted");
  const timer = setTimeout(() => kill("timeout"), seconds * 1000);
  signal.addEventListener("abort", abort, { once: true });
  const elapsed = () => Math.round(performance.now() - start);
  try {
    const exit = new Promise<number | null>((resolve, reject) => {
      child.on("error", reject);
      child.on("close", resolve);
    });
    if (!child.stdin || !child.stdout || !child.stderr) {
      kill("infrastructure-error");
      throw new Error("CLI pipes unavailable");
    }
    if (turns) {
      child.on("message", (raw: unknown) => {
        if (stop || signal.aborted || !child.connected) return;
        if (elapsed() >= seconds * 1000) return kill("timeout");
        try {
          const reply = repositoryTool(work, trial.task, raw);
          parser.actions.push(reply.action);
          if (elapsed() >= seconds * 1000) return kill("timeout");
          child.send(reply.text, (error) => {
            if (error && !stop) kill("infrastructure-error");
          });
        } catch {
          kill("infrastructure-error");
        }
      });
    }
    child.stderr.on("data", (chunk) => {
      stderr = (stderr + String(chunk)).slice(-1800);
    });
    const lines = createInterface({ input: child.stdout });
    lines.on("line", (s) => parser.line(s, elapsed()));
    child.stdin.on("error", () => {
      /* reported by the exit status */
    });
    if (signal.aborted) abort();
    else child.stdin.end(prompt);
    const code = await exit;
    const out = parser.finish(code, elapsed(), stderr.trim().split("\n").at(-1));
    if (stop) {
      out.status = stop;
      out.detail = stop;
    }
    return out;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
