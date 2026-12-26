import { execFileSync, spawn } from "node:child_process";
import { hash } from "node:crypto";
import { writeFileSync, readFileSync, existsSync, realpathSync, globSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { createInterface } from "node:readline";
import { z } from "zod";
import { digest, empty, redact, type Telemetry, type Trial, type Harness } from "./model.js";
import { repositoryTool, type Workspace } from "./workspace.js";
import { toolNames } from "./pi-tools.js";

const home = homedir();
const piDir = join(home, ".pi/agent");
const codexDir = join(home, ".codex");
function executable(h: Harness) {
  if (h === "pi") return process.execPath;
  const cmd = realpathSync(execFileSync("/usr/bin/which", ["codex"], { encoding: "utf8" }).trim());
  if (!cmd.endsWith(".js")) return cmd;
  const matches = globSync(
    join(dirname(cmd), "../node_modules/@openai/codex-darwin-*/vendor/*/bin/codex"),
  );
  if (matches.length !== 1) throw Error("Need one native Codex executable");
  return realpathSync(matches[0]!);
}
function entry(h: Harness) {
  if (h === "codex") return [];
  const version = readFileSync(join(piDir, "install/current-version"), "utf8").trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Unknown managed Pi version");
  return [realpathSync(join(piDir, "install/releases", version, "node_modules/.bin/pi"))];
}

function resolveClient(h: Harness) {
  const exe = executable(h);
  const cli = entry(h);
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
export function inspect(h: Harness, autonomous = false) {
  const { exe, cli, identity } = resolveClient(h);
  const read = (...args: string[]) =>
    execFileSync(exe, [...cli, ...args], {
      encoding: "utf8",
      timeout: 10000,
      stdio: ["ignore", "pipe", "pipe"],
    });
  const version = read("--version").trim();
  const flags = read(
    ...(h === "pi"
      ? ["--offline", "--no-extensions", "--no-mcp", "--no-context-files", "--no-skills", "--help"]
      : ["exec", "--help"]),
  );
  const required =
    h === "pi"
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
  if (required.some((f) => !flags.includes(f))) throw Error(h + " missing required options");
  const models: Record<string, string[] | null> = {};
  if (h === "pi") {
    for (const line of read(
      "--offline",
      "--no-mcp",
      "--no-extensions",
      "--no-skills",
      "--list-models",
      "gpt-6",
    ).split("\n")) {
      const [provider, id] = line.trim().split(/\s+/);
      if (provider === "openai-codex" && id?.startsWith("gpt-6")) models[id] = null;
    }
  } else if (existsSync(join(codexDir, "models_cache.json"))) {
    for (const m of catalog.parse(
      JSON.parse(readFileSync(join(codexDir, "models_cache.json"), "utf8")),
    ).models)
      if (m.slug.startsWith("gpt-6"))
        models[m.slug] = m.supported_reasoning_levels.map((x) => x.effort);
  }
  return {
    version,
    identity,
    models,
    provider: h === "pi" ? ("openai-codex" as const) : ("openai" as const),
    authFile: existsSync(join(h === "pi" ? piDir : codexDir, "auth.json")),
  };
}

const record = z.record(z.string(), z.unknown());
function obj(x: unknown) {
  return record.safeParse(x).data ?? {};
}
function num(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}
function str(x: unknown) {
  return typeof x === "string" ? redact(x) : null;
}

type ClientEvent = z.infer<typeof record>;

export function stream(harness: Harness, autonomous = false) {
  const data = empty();
  if (autonomous) data.turns = 0;
  let final = false;
  let unexpected = false;
  let invalid = false;
  let ended = false;
  let problem = "";
  const warnings = new Set<string>();

  function line(s: string, ms: number) {
    if (!s.trim()) return;
    let event;
    try {
      event = record.parse(JSON.parse(s));
    } catch {
      invalid = true;
      return;
    }
    const kind = event.type;
    if (typeof kind !== "string") {
      invalid = true;
      return;
    }
    if (kind === "error" || kind === "turn.failed")
      problem = str(obj(event.error).message) ?? str(event.message) ?? "Request failed";
    if (harness === "pi") handlePiEvent(kind, event, ms);
    else handleCodexEvent(kind, event);
  }

  function handlePiEvent(kind: string, event: ClientEvent, ms: number) {
    if (kind === "message_update" && obj(event.assistantMessageEvent).type === "text_delta")
      data.firstMs ??= ms;
    if (kind === "tool_execution_end") {
      if (!autonomous) {
        data.actions.push(event.isError ? "denied or failed tool" : "completed tool");
        return;
      }
      if (!toolNames.includes(String(event.toolName))) unexpected = true;
      else if (event.isError) data.actions.push("failed " + String(event.toolName));
    }
    if (kind === "agent_end") ended = true;
    if (kind !== "message_end") return;
    const message = obj(event.message);
    if (message.role !== "assistant") return;
    ended = false;
    data.answer = "";
    final = message.stopReason === "stop";
    // Pi may retry a transport failure inside a single CLI invocation.
    // Only a later successful terminal assistant message supersedes that error.
    if (message.stopReason === "error" || message.stopReason === "aborted") {
      problem = str(message.errorMessage) ?? "Provider error";
    } else if (message.stopReason === "stop" && problem) {
      warnings.add(
        autonomous
          ? "Recovered from a provider error. Usage may be incomplete."
          : "Recovered from an earlier provider error. Usage covers the final response.",
      );
      problem = "";
    }
    if (Array.isArray(message.content))
      data.answer = message.content
        .map((c) => obj(c))
        .filter((c) => c.type === "text")
        .map((c) => str(c.text) ?? "")
        .join("")
        .trim();
    recordPiTurn(message);
  }

  function recordPiTurn(message: ClientEvent) {
    const settings = {
      model: str(message.model),
      provider: str(message.provider),
      effort: str(message.thinkingLevel),
    };
    for (const k of ["model", "provider", "effort"] as const) {
      if (data.turns && data[k] !== null && settings[k] !== null && data[k] !== settings[k])
        invalid = true;
      data[k] = data.turns && data[k] === null ? null : settings[k];
    }
    const reported = obj(message.usage);
    // Pi uses a price table, not the amount billed to the account.
    const usage = {
      input: num(reported.input),
      output: num(reported.output),
      cache: num(reported.cacheRead),
      reasoning: num(reported.reasoningTokens),
      cost: num(obj(reported.cost).total),
    };
    for (const k of ["input", "output", "cache", "reasoning", "cost"] as const) {
      const previous = data[k],
        current = usage[k];
      data[k] = !data.turns
        ? current
        : previous === null || current === null
          ? null
          : previous + current;
    }
    if (autonomous) data.turns = (data.turns ?? 0) + 1;
  }

  function handleCodexEvent(kind: string, event: ClientEvent) {
    const item = obj(event.item);
    if (kind === "item.completed") {
      if (item.type === "agent_message") {
        data.answer = str(item.text)?.trim() ?? "";
      } else if (item.type === "error") {
        const msg = str(item.message) ?? "";
        if (msg.startsWith("Under-development features enabled: skip_host_skill_discovery"))
          warnings.add("Experimental host skill isolation.");
        else if (msg.startsWith("Failed to read global AGENTS.md"))
          warnings.add("Global AGENTS.md excluded.");
        else if (msg.startsWith("Code Mode is unavailable because code-mode host is disabled"))
          warnings.add("Code mode disabled.");
        else problem = msg || "CLI error";
      } else if (item.type !== "reasoning")
        data.actions.push(String(item.type) + ": " + (str(item.status) ?? "completed"));
    }
    if (kind === "turn.completed") {
      const u = obj(event.usage);
      data.input = num(u.input_tokens);
      data.output = num(u.output_tokens);
      data.cache = num(u.cached_input_tokens);
      data.reasoning = num(u.reasoning_output_tokens);
      data.model = str(event.model);
      data.provider = str(event.model_provider);
      data.effort = str(event.reasoning_effort);
      ended = true;
    }
  }

  function finish(exit: number | null, ms: number, stderr = ""): Telemetry {
    data.ms = ms;
    if (invalid) data.detail = "Invalid structured event";
    else if (unexpected || (!autonomous && data.actions.length)) {
      data.status = "blocked";
      data.detail = "Unexpected tool use";
    } else if (autonomous && exit === 75) {
      data.status = "turn-limit";
      data.detail = "Assistant turn budget exhausted";
    } else if (autonomous && exit === 76) {
      data.status = "blocked";
      data.detail = "Unexpected Pi tool set or missing turn budget";
    } else if (exit !== 0 || !ended || !data.answer || problem || (harness === "pi" && !final)) {
      const reason = problem || stderr;
      if (
        /model.*(unsupported|not supported|not found|does not exist)|unsupported.*effort/i.test(
          reason,
        )
      )
        data.status = "unsupported";
      data.detail = redact(reason || "No complete final answer").slice(0, 500);
    } else {
      data.status = "completed";
      data.detail = [...warnings].join(" ");
    }
    return data;
  }
  return { line, finish, actions: data.actions };
}

// These trusted clients can authenticate. No candidate shell, MCP, plugins or delegated tools.
// Only the named CLI executable can start. Generated source never runs inside this boundary.
function invocation(
  t: Trial,
  w: Workspace,
  { exe, cli }: ReturnType<typeof resolveClient>,
  bridgeSource: string,
) {
  const pi = t.harness === "pi";
  const config = pi ? piDir : codexDir;
  const q = (p: string) => JSON.stringify(p);
  const policy = `(version 1)(allow default)
 (deny process-exec)(allow process-exec (literal ${q(exe)}))
 (deny file-read* (subpath "/Users") (subpath "/Volumes") (subpath "/private/var/folders") (subpath "/private/tmp"))
 (allow file-read-metadata (subpath "/private/var/folders") (subpath "/Users"))
 (allow file-read* (subpath ${q(w.dir)}) (subpath ${q(config)}) ${pi ? "" : "(subpath " + q(dirname(exe)) + ")"})
 (deny file-write*)(allow file-write* (subpath ${q(w.dir)}) (literal "/dev/null") (subpath ${q(config)}))
 (deny file-write* (subpath ${q(w.cwd)}))`;
  const bridge = join(w.dir, "pi-tools.mjs");
  if (t.turns) {
    if (!pi) throw Error("Autonomous tools require Pi");
    writeFileSync(bridge, bridgeSource, { flag: "wx" });
  }
  const env = {
    ...(t.turns ? { HARNESS_TURNS: String(t.turns) } : {}),
    HOME: w.dir,
    TMPDIR: w.dir,
    LANG: "en_US.UTF-8",
    PATH: "/usr/bin:/bin:/opt/homebrew/bin",
    CODEX_HOME: codexDir,
    PI_CODING_AGENT_DIR: piDir,
    NO_COLOR: "1",
  };
  const args = pi
    ? [
        ...cli,
        "--offline",
        ...(t.turns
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
        t.provider,
        "--model",
        t.model,
        "--thinking",
        t.effort,
      ]
    : [
        "exec",
        "--json",
        "--ephemeral",
        "--ignore-user-config",
        "--ignore-rules",
        "--no-subagents",
        "--sandbox",
        "read-only",
        "--model",
        t.model,
        "-c",
        `model_reasoning_effort="${t.effort}"`,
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
        ].flatMap((x) => ["--disable", x]),
        "--enable",
        "skip_host_skill_discovery",
        "-",
      ];
  return { env, argv: ["-p", policy, exe, ...args] };
}

export function checkClient(t: Trial, w: Workspace) {
  const command = resolveClient(t.harness);
  const { env, argv } = invocation(
    t,
    w,
    command,
    t.turns ? readFileSync("dist/pi-tools.js", "utf8") : "",
  );
  // Exercise the same file rules with a trusted probe; only substitute the probe executable.
  const testPolicy = argv[1]!.replace(
    "(allow process-exec (literal " + JSON.stringify(argv[2]) + "))",
    "(allow process-exec (literal " + JSON.stringify(process.execPath) + "))",
  );
  const code = `const fs=require('node:fs');const deny=f=>{try{f();process.exit(2)}catch(e){if(!['EPERM','EACCES'].includes(e.code))throw e}};
 fs.writeFileSync('../canary','yes');deny(()=>fs.readFileSync(${JSON.stringify(realpathSync("grader/acceptance.test.ts"))}));deny(()=>fs.writeFileSync('denied','1'));
 deny(()=>require('node:child_process').execFileSync('/bin/sh',['-c','exit 0']));`;
  execFileSync("/usr/bin/sandbox-exec", ["-p", testPolicy, process.execPath, "-e", code], {
    cwd: w.cwd,
    env,
    timeout: 10000,
  });
  const flags = [...command.cli, "--version"];
  const v = execFileSync("/usr/bin/sandbox-exec", [...argv.slice(0, 3), ...flags], {
    cwd: w.cwd,
    env,
    encoding: "utf8",
    timeout: 10000,
  });
  if (!v.trim()) throw Error("Sandboxed CLI failed to start");
}

export function prepareClient(harness: Harness, identity: string, bridgeSource: string) {
  const command = resolveClient(harness);
  if (command.identity !== identity)
    throw Error("CLI changed. Stopped before sending the next prompt.");
  return runClient.bind(null, command, bridgeSource);
}

async function runClient(
  command: ReturnType<typeof resolveClient>,
  bridgeSource: string,
  t: Trial,
  w: Workspace,
  prompt: string,
  seconds: number,
  signal: AbortSignal,
): Promise<Telemetry> {
  const { env, argv } = invocation(t, w, command, bridgeSource);
  const parser = stream(t.harness, !!t.turns);
  const start = performance.now();
  const child = spawn("/usr/bin/sandbox-exec", argv, {
    cwd: w.cwd,
    env,
    detached: true,
    stdio: t.turns ? ["pipe", "pipe", "pipe", "ipc"] : ["pipe", "pipe", "pipe"],
  });
  let stderr = "",
    stop: Telemetry["status"] | undefined;
  const kill = (why: Telemetry["status"]) => {
    stop = why;
    if (child.pid)
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        /* already exited */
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
      throw Error("CLI pipes unavailable");
    }
    if (t.turns)
      child.on("message", (raw: unknown) => {
        if (stop || signal.aborted || !child.connected) return;
        if (elapsed() >= seconds * 1000) return kill("timeout");
        try {
          const reply = repositoryTool(w, t.task, raw);
          parser.actions.push(reply.action);
          if (elapsed() >= seconds * 1000) return kill("timeout");
          child.send(reply.text, (error) => {
            if (error && !stop) kill("infrastructure-error");
          });
        } catch {
          kill("infrastructure-error");
        }
      });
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
