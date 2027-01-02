import { z } from "zod";
import { empty, redact, type Telemetry, type Harness } from "./model.js";
import { toolNames } from "./pi-tools.js";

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

function piAnswer(content: unknown) {
  if (!Array.isArray(content)) return "";
  return content
    .map((item) => obj(item))
    .filter((item) => item.type === "text")
    .map((item) => str(item.text) ?? "")
    .join("")
    .trim();
}

function addUsage(previous: number | null, current: number | null) {
  // One missing turn makes the total unknown, not zero.
  return previous === null || current === null ? null : previous + current;
}

function codexWarning(message: string) {
  if (message.startsWith("Under-development features enabled: skip_host_skill_discovery"))
    return "Experimental host skill isolation.";
  if (message.startsWith("Failed to read global AGENTS.md")) return "Global AGENTS.md excluded.";
  if (message.startsWith("Code Mode is unavailable because code-mode host is disabled"))
    return "Code mode disabled.";
  return undefined;
}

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
    let event: ClientEvent;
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
    switch (kind) {
      case "message_update":
        if (obj(event.assistantMessageEvent).type === "text_delta") data.firstMs ??= ms;
        break;
      case "tool_execution_end":
        recordPiTool(event);
        break;
      case "agent_end":
        ended = true;
        break;
      case "message_end": {
        const message = obj(event.message);
        if (message.role === "assistant") recordPiTurn(message);
        break;
      }
    }
  }

  function recordPiTool(event: ClientEvent) {
    if (!autonomous) {
      data.actions.push(event.isError ? "denied or failed tool" : "completed tool");
      return;
    }
    const name = String(event.toolName);
    if (!toolNames.includes(name)) unexpected = true;
    else if (event.isError) data.actions.push("failed " + name);
  }

  function recordPiTurn(message: ClientEvent) {
    ended = false;
    final = message.stopReason === "stop";
    data.answer = piAnswer(message.content);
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
    recordSettings(message);
    recordUsage(obj(message.usage));
    if (autonomous) data.turns = (data.turns ?? 0) + 1;
  }

  function recordSettings(message: ClientEvent) {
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
  }

  function recordUsage(reported: ClientEvent) {
    // Pi uses a price table, not the amount billed to the account.
    const usage = {
      input: num(reported.input),
      output: num(reported.output),
      cache: num(reported.cacheRead),
      reasoning: num(reported.reasoningTokens),
      cost: num(obj(reported.cost).total),
    };
    for (const k of ["input", "output", "cache", "reasoning", "cost"] as const) {
      data[k] = data.turns ? addUsage(data[k], usage[k]) : usage[k];
    }
  }

  function recordCodexItem(item: ClientEvent) {
    switch (item.type) {
      case "agent_message":
        data.answer = str(item.text)?.trim() ?? "";
        break;
      case "error": {
        const message = str(item.message) ?? "";
        const warning = codexWarning(message);
        if (warning) warnings.add(warning);
        else problem = message || "CLI error";
        break;
      }
      case "reasoning":
        break;
      default:
        data.actions.push(String(item.type) + ": " + (str(item.status) ?? "completed"));
    }
  }

  function handleCodexEvent(kind: string, event: ClientEvent) {
    // Each ephemeral exec represents one turn. Never pair an answer with
    // another turn's completion or accept output after the terminal event.
    if (ended && ["item.completed", "turn.started", "turn.completed"].includes(kind)) {
      invalid = true;
      return;
    }
    if (kind === "turn.started") data.answer = "";
    if (kind === "item.completed") recordCodexItem(obj(event.item));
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

  function recordFailure(stderr: string) {
    const reason = problem || stderr;
    if (
      /model.*(unsupported|not supported|not found|does not exist)|unsupported.*effort/i.test(
        reason,
      )
    )
      data.status = "unsupported";
    data.detail = redact(reason || "No complete final answer").slice(0, 500);
  }

  function hasFinalAnswer() {
    return ended && Boolean(data.answer) && !problem && (harness !== "pi" || final);
  }

  function toolInterruption(exit: number | null) {
    if (unexpected || (!autonomous && data.actions.length))
      return { status: "blocked", detail: "Unexpected tool use" } as const;
    if (!autonomous) return;
    if (exit === 75)
      return { status: "turn-limit", detail: "Assistant turn budget exhausted" } as const;
    if (exit === 76)
      return {
        status: "blocked",
        detail: "Unexpected Pi tool set or missing turn budget",
      } as const;
    return undefined;
  }

  function finish(exit: number | null, ms: number, stderr = ""): Telemetry {
    data.ms = ms;
    const interruption = toolInterruption(exit);
    if (invalid) data.detail = "Invalid structured event";
    else if (interruption) Object.assign(data, interruption);
    else if (exit === 0 && hasFinalAnswer()) {
      data.status = "completed";
      data.detail = [...warnings].join(" ");
    } else recordFailure(stderr);
    return data;
  }
  return { line, finish, actions: data.actions };
}
