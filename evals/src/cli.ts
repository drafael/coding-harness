import { parseArgs } from "node:util";
import { join } from "node:path";
import { z } from "zod";
import { inspect } from "./adapters.js";
import { options, root, redact } from "./model.js";
import { approve, executePlan, plan, preflight } from "./runner.js";
import { prepareUpstream } from "./upstream.js";
import { generate } from "./report.js";

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const string = { type: "string" } as const;
  switch (cmd) {
    case "prepare-upstream": {
      parseArgs({ args });
      await prepareUpstream();
      break;
    }
    case "doctor": {
      parseArgs({ args });
      for (const h of ["pi", "codex"] as const) {
        try {
          const info = inspect(h);
          preflight([h]);
          console.log(h, {
            ...info,
            isolation: "passed",
            account: "unverified",
          });
        } catch (e) {
          console.error(
            h,
            e instanceof Error ? redact(e.message) : "Unavailable",
          );
          process.exitCode = 1;
        }
      }
      break;
    }
    case "plan": {
      const { values: v } = parseArgs({
        args,
        options: {
          harness: string,
          model: string,
          effort: string,
          suite: string,
          profile: string,
          "instructions-at": string,
          repeat: string,
          seconds: string,
          turns: string,
        },
      });
      const o = options.parse({
        harness: v.harness?.split(","),
        model: v.model?.split(","),
        effort: v.effort?.split(","),
        suite: v.suite ?? "smoke",
        profile: v.profile?.includes(",")
          ? v.profile.split(",")
          : (v.profile ?? "controlled"),
        instructionsAt: v["instructions-at"],
        repeat: Number(v.repeat ?? 1),
        seconds: Number(v.seconds ?? 120),
        ...(v.turns === undefined ? {} : { turns: Number(v.turns) }),
      });
      console.log(JSON.stringify(plan(o), null, 2));
      break;
    }
    case "run": {
      const { values: v } = parseArgs({
        args,
        options: { plan: string, approve: string },
      });
      if (!v.plan || !v.approve)
        throw Error("Required: --plan PATH --approve SHA256");
      const p = approve(v.plan, v.approve);
      const stop = new AbortController();
      const cancel = () => stop.abort();
      process.on("SIGINT", cancel);
      process.on("SIGTERM", cancel);
      try {
        await executePlan(p, stop.signal, generate);
        if (stop.signal.aborted) process.exitCode = 130;
      } finally {
        process.off("SIGINT", cancel);
        process.off("SIGTERM", cancel);
      }
      break;
    }
    case "report": {
      const { values: v } = parseArgs({
        args,
        options: { run: string, format: string, ratings: string },
      });
      if (v.format && v.format !== "html")
        throw Error("Only HTML reports are supported");
      generate(join(root, "runs", z.uuid().parse(v.run)), v.ratings);
      break;
    }
    default:
      console.log(
        "harness-eval doctor | prepare-upstream | plan --harness pi,codex --model ID[,ID] --effort medium,high,xhigh [--profile controlled,agents,skills,combined | typescript-coder | debug-error | personal] [--instructions-at high] [--suite smoke|standard|advanced|autonomous|historical|upstream|probe] [--turns N (required for autonomous, historical and upstream, Pi only)] | run --plan PATH --approve SHA256 | report --run UUID [--ratings FILE]",
      );
      if (cmd !== "--help") process.exitCode = 1;
  }
}
main().catch((e) => {
  console.error(redact(e instanceof Error ? e.message : "Unknown error"));
  process.exitCode = 1;
});
