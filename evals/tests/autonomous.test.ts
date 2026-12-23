import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { stream } from "../src/adapters.js";
import { autonomous, autonomousPilot } from "../src/autonomous.js";
import { incidentRepairs } from "./incident-repairs.js";
import { promptFor } from "../src/cases.js";
import { digest, empty, options, type Trial } from "../src/model.js";
import { generate, report, rows } from "../src/report.js";
import { attempt, grade, matrix } from "../src/runner.js";
import { observe, repositoryTool, workspace } from "../src/workspace.js";

const base: Trial = {
  harness: "pi",
  provider: "openai-codex",
  model: "gpt-6-luna",
  profile: "controlled",
  effort: "high",
  task: "outbox-drain",
  turns: 8,
  repeat: 1,
  id: randomUUID(),
};

test("explicit Pi-only turn budget, separate from closed-book suites", () => {
  const config = options.parse({
    harness: ["pi"],
    model: [base.model],
    effort: ["high"],
    profile: "controlled",
    suite: "autonomous",
    turns: 8,
    repeat: 1,
    seconds: 120,
  });
  const hosts = {
    pi: {
      version: "fixture",
      provider: base.provider,
      models: { [base.model]: null },
      authFile: false,
    },
  };
  expect(
    matrix(config, hosts)
      .trials.map((t) => [t.task, t.turns])
      .sort(),
  ).toEqual([
    ["formula-rebuild", 8],
    ["frame-stream", 8],
    ["lease-pool", 8],
    ["partition-pump", 8],
    ["release-train", 8],
    ["replica-frontier", 8],
    ["seat-holds", 8],
    ["shard-resume", 8],
  ]);
  expect(() => matrix({ ...config, turns: undefined }, hosts)).toThrow(/turns/);
  expect(() => matrix({ ...config, harness: ["pi", "codex"] }, hosts)).toThrow(
    /pi/,
  );
  expect(() => matrix({ ...config, suite: "advanced" }, hosts)).toThrow(
    /turns/,
  );
  for (const task of autonomous) {
    const prompt = promptFor(task, 8);
    expect(prompt).toContain("8 assistant turns");
    expect(prompt).not.toContain(task.files["service.ts"]);
    expect(task.checks).toHaveLength(4);
    const visible = prompt + Object.values(task.files).join("\n");
    for (const c of task.checks.slice(1)) {
      expect(visible).not.toContain(c.name);
      expect(visible).not.toContain(c.driver);
    }
  }
});

test("original reports require the exact two-task revision and its task IDs", () => {
  const revision =
    "d5c2a1986e37b491056d509042a75a4641f2324821f1e71c90b837cf4409c3d0";
  expect(digest(JSON.stringify(autonomousPilot))).toBe(revision);
  const folder = mkdtempSync(join(tmpdir(), "pilot-report-"));
  try {
    const manifest = {
      id: randomUUID(),
      options: {
        suite: "autonomous",
        model: [base.model],
        effort: [base.effort],
        harness: [base.harness],
        profile: base.profile,
        turns: base.turns,
        seconds: 240,
        repeat: 1,
      },
      trials: [base],
      excluded: [],
      snapshot: { revision },
    };
    const save = () =>
      writeFileSync(join(folder, "manifest.json"), JSON.stringify(manifest));
    writeFileSync(
      join(folder, "results.jsonl"),
      JSON.stringify({
        ...base,
        observed: empty(),
        grade: "inconclusive",
        category: "Async recovery",
        started: true,
        checks: [],
        changed: [],
      }) + "\n",
    );
    writeFileSync(join(folder, "ratings.json"), "{}");
    save();
    generate(folder);
    expect(existsSync(join(folder, "report.html"))).toBe(true);
    manifest.snapshot.revision = digest(JSON.stringify(autonomous));
    save();
    expect(() => generate(folder)).toThrow(/revision changed/);
    manifest.snapshot.revision = revision;
    manifest.trials = [{ ...base, task: autonomous[0]!.id }];
    save();
    expect(() => generate(folder)).toThrow(/revision changed/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("Pi bridge stops before an extra turn or an unapproved tool set", async () => {
  for (const extra of [false, true]) {
    const child = spawn(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import register,{toolNames} from "./src/pi-tools.ts";
      let beforeTurn;
      register({
        registerTool(){},
        getActiveTools(){return ${extra} ? [...toolNames,"bash"] : toolNames},
        on(event,fn){if(event==="context")beforeTurn=fn}
      });
      beforeTurn();process.stdout.write("first");
      beforeTurn();process.stdout.write("second");
    `,
      ],
      {
        stdio: ["ignore", "pipe", "ignore", "ipc"],
        env: { HARNESS_TURNS: "1" },
        timeout: 4000,
      },
    );
    let output = "";
    child.stdout?.on("data", (chunk) => (output += String(chunk)));
    const code = await new Promise<number | null>((resolve, reject) => {
      child.on("close", resolve);
      child.on("error", reject);
    });
    expect(code).toBe(extra ? 76 : 75);
    expect(output).toBe(extra ? "" : "first");
  }
});

test("aggregate every assistant turn without filling missing usage or accepting mixed settings", () => {
  const replay = (second: string, exit = 0) => {
    const s = stream("pi", true);
    for (const model of [base.model, second]) {
      const last = s.actions.length > 0;
      s.line(
        JSON.stringify({
          type: "message_end",
          message: {
            role: "assistant",
            model,
            provider: base.provider,
            thinkingLevel: "high",
            stopReason: last ? "stop" : "toolUse",
            content: [{ type: "text", text: last ? "Done" : "Looking" }],
            usage: {
              input: 10,
              output: 5,
              cost: { total: 0.01 },
              reasoningTokens: last ? 2 : undefined,
            },
          },
        }),
        1,
      );
      if (!last) s.actions.push("list");
    }
    s.line('{"type":"agent_end"}', 3);
    return s.finish(exit, 4);
  };
  expect(replay(base.model)).toMatchObject({
    status: "completed",
    turns: 2,
    input: 20,
    output: 10,
    cost: 0.02,
    reasoning: null,
    answer: "Done",
  });
  expect(replay("gpt-6.2-sol").status).not.toBe("completed");
  expect(replay(base.model, 75).status).toBe("turn-limit");
  const s = stream("pi", true);
  s.line('{"type":"tool_execution_end","toolName":"bash"}', 1);
  expect(s.finish(0, 5).status).toBe("blocked");
});

test("repository tools allow only exact fixture names and unique literal edits", () => {
  const task = autonomousPilot[0]!;
  const w = workspace(task);
  try {
    const tool = (name: string, args: object = {}) =>
      repositoryTool(w, task.id, { name, args });
    const before = w.capture();
    expect(tool("repo_list").text.split("\n")).toEqual(Object.keys(task.files));
    for (const file of [
      "../hidden",
      "/etc/passwd",
      ".git/config",
      "./service.ts",
      "__proto__",
    ])
      expect(tool("repo_read", { file }).action).toBe("denied");
    for (const file of [
      "contract.ts",
      "public.mjs",
      "consumer.ts",
      ".git/config",
      "../service.ts",
    ])
      expect(
        tool("repo_edit", { file, oldText: "e", newText: "" }).action,
      ).toBe("denied");
    expect(tool("repo_test", { command: "exit 1" }).action).toBe("denied");
    expect(
      tool("repo_edit", { file: "service.ts", oldText: "e", newText: "" })
        .action,
    ).toContain("failed");
    expect(w.capture()).toEqual(before);
    const file = "legacy.ts";
    expect(
      tool("repo_edit", { file, oldText: task.files[file], newText: "$&" })
        .action,
    ).toBe("edit legacy.ts");
    expect(tool("repo_read", { file }).text).toBe("$&");
  } finally {
    w.cleanup();
  }
});

const solutions: Record<string, Record<string, string>> = {
  ...incidentRepairs,
  "mirror-replay": {
    "legacy.ts": `import type {Entry,Legacy} from './contract.ts';
export function decode(e:Entry|Legacy):Entry {return 'seq' in e ? {tenant:e.owner,id:e.key,revision:e.seq,value:e.text??null}:{...e}}`,
    "service.ts": `import type {Contract,Entry} from './contract.ts';import {decode} from './legacy.ts';
export const service:Contract=(base,groups)=>{
  const output:Entry[]=[];
  for(const raw of [...base,...groups.flat()]){
    const next=decode(raw);
    const i=output.findIndex(x=>x.tenant===next.tenant&&x.id===next.id);
    if(i<0)output.push(next);
    else if(next.revision>output[i].revision || (next.revision===output[i].revision && output[i].value!==null))output[i]=next;
  }
  return output;
};`,
  },
  "outbox-drain": {
    "drain.ts": `export async function drain(q:string[],send:(job:string)=>Promise<void>){while(q.length){await send(q[0]);q.shift()}}`,
    "service.ts": `import type {Contract} from './contract.ts';import {drain} from './drain.ts';
export const service:Contract=send=>{
  const jobs=new Map<string,string[]>(),active=new Map<string,Promise<void>>();
  function queue(t:string){if(!jobs.has(t))jobs.set(t,[]);return jobs.get(t)!}
  return {push(t,j){queue(t).push(j)},flush(t){
    const old=active.get(t);if(old)return old;
    const work=Promise.resolve().then(()=>drain(queue(t),j=>send(t,j))).finally(()=>active.delete(t));
    active.set(t,work);return work;
  }};
};`,
  },
};

const offline = test.runIf(process.platform === "darwin");
for (const task of autonomous)
  offline(
    task.id +
      ": fixing the public symptom alone leaves application regressions",
    () => {
      const w = workspace(task);
      try {
        const before = w.capture();
        const helper = task.allowed.find((f) => f !== "service.ts")!;
        const edit = repositoryTool(w, task.id, {
          name: "repo_edit",
          args: {
            file: helper,
            oldText: task.files[helper],
            newText: incidentRepairs[task.id]![helper],
          },
        });
        expect(edit.action).toBe("edit " + helper);
        expect(
          repositoryTool(w, task.id, { name: "repo_test", args: {} }).action,
        ).toBe("test: passed");
        const { observation } = observe(w, task, "", before);
        const result = grade(w.dir, observation, task);
        expect(result.grade).toBe("failed");
        expect(result.checks.slice(0, 3)).toEqual([
          "passed · submission and scope",
          "passed · strict TypeScript",
          "passed · behavior: public reproduction",
        ]);
        expect(
          result.checks.filter((c) => c.startsWith("failed · behavior:"))
            .length,
        ).toBeGreaterThanOrEqual(2);
      } finally {
        w.cleanup();
      }
    },
    15000,
  );

for (const task of [...autonomousPilot, ...autonomous])
  offline(
    task.id + ": reproduce, repair and grade the actual repository",
    async () => {
      const folder = mkdtempSync(join(tmpdir(), "agent-eval-"));
      let tmp = "";
      try {
        const trial = { ...base, task: task.id, id: randomUUID() };
        const result = await attempt(
          trial,
          folder,
          10,
          new AbortController().signal,
          async (t, w) => {
            tmp = w.dir;
            const actions: string[] = [];
            function act(name: string, args: object = {}) {
              const reply = repositoryTool(w, t.task, { name, args });
              actions.push(reply.action);
              return reply.text;
            }
            act("repo_test");
            for (const [file, newText] of Object.entries(solutions[t.task]!)) {
              const oldText = act("repo_read", { file });
              act("repo_edit", { file, oldText, newText });
            }
            act("repo_test");
            return {
              ...empty(),
              actions,
              turns: 6,
              status: "completed",
              detail: "",
              answer: "Repaired the repository.",
            };
          },
        );
        expect(result.observed.actions.at(0)).toBe("test: failed");
        expect(result.observed.actions.at(-1)).toBe("test: passed");
        expect(result.grade, result.checks.join("\n")).toBe("passed");
        expect(result.behavior).toEqual({ passed: 4, total: 4 });
        expect(result.changed.sort()).toEqual([...task.allowed].sort());
        expect(existsSync(tmp)).toBe(false);
        const html = report(rows([result], {}), "autonomous");
        expect(html).toContain("Autonomous runs · tool use and recovery");
        expect(html).not.toContain("Closed-book responses");
        const fresh = workspace(task);
        try {
          expect(fresh.capture().files).toEqual(task.files);
        } finally {
          fresh.cleanup();
        }
      } finally {
        rmSync(folder, { recursive: true, force: true });
      }
    },
    15000,
  );

offline(
  "public-only fix cannot pass hidden checks; final text cannot repair the tree",
  async () => {
    const folder = mkdtempSync(join(tmpdir(), "agent-eval-"));
    try {
      const result = await attempt(
        base,
        folder,
        10,
        new AbortController().signal,
        async (t, w) => {
          const edit = repositoryTool(w, t.task, {
            name: "repo_edit",
            args: {
              file: "drain.ts",
              oldText: "await deliver(queue.shift()!);",
              newText: "{await deliver(queue[0]!);queue.shift();}",
            },
          });
          const check = repositoryTool(w, t.task, {
            name: "repo_test",
            args: {},
          });
          return {
            ...empty(),
            actions: [edit.action, check.action],
            status: "completed",
            answer: JSON.stringify({
              answer: "fixed",
              files: solutions[t.task],
            }),
          };
        },
      );
      expect(result.observed.actions.at(-1)).toBe("test: passed");
      expect(result.grade).toBe("failed");
      expect(result.checks).toContain("passed · behavior: public reproduction");
      expect(result.checks).toContain(
        "failed · behavior: overlap, isolation and backpressure",
      );
      expect(result.changed).toEqual(["drain.ts"]);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  },
  15000,
);
