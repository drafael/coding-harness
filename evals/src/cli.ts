import { parseArgs } from "node:util";
import { join } from "node:path";
import { z } from "zod";
import { options, root, redact } from "./model.js";

const stringOption = { type: "string" } as const;

async function doctor(args: string[]) {
  const { inspect } = await import("./adapters.js");
  const { preflight } = await import("./runner.js");
  parseArgs({ args });
  for (const harness of ["pi", "codex"] as const) {
    try {
      const info = inspect(harness);
      preflight([harness]);
      console.log(harness, {
        ...info,
        isolation: "passed",
        account: "unverified",
      });
    } catch (e) {
      console.error(harness, e instanceof Error ? redact(e.message) : "Unavailable");
      process.exitCode = 1;
    }
  }
}

function planOptions(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      harness: stringOption,
      model: stringOption,
      effort: stringOption,
      suite: stringOption,
      profile: stringOption,
      "instructions-at": stringOption,
      repeat: stringOption,
      seconds: stringOption,
      turns: stringOption,
    },
  });
  return options.parse({
    harness: values.harness?.split(","),
    model: values.model?.split(","),
    effort: values.effort?.split(","),
    suite: values.suite ?? "smoke",
    profile: values.profile?.includes(",")
      ? values.profile.split(",")
      : (values.profile ?? "controlled"),
    instructionsAt: values["instructions-at"],
    repeat: Number(values.repeat ?? 1),
    seconds: Number(values.seconds ?? 120),
    ...(values.turns === undefined ? {} : { turns: Number(values.turns) }),
  });
}

async function run(args: string[]) {
  const { values } = parseArgs({
    args,
    options: { plan: stringOption, approve: stringOption },
  });
  if (!values.plan || !values.approve) throw Error("Required: --plan PATH --approve SHA256");
  const { approve } = await import("./planning.js");
  const { executePlan } = await import("./runner.js");
  const { generate } = await import("./report.js");
  const approved = approve(values.plan, values.approve);
  const stop = new AbortController();
  const cancel = () => stop.abort();
  process.on("SIGINT", cancel);
  process.on("SIGTERM", cancel);
  try {
    await executePlan(approved, stop.signal, generate);
    if (stop.signal.aborted) process.exitCode = 130;
  } finally {
    process.off("SIGINT", cancel);
    process.off("SIGTERM", cancel);
  }
}

async function report(args: string[]) {
  const { generate } = await import("./report.js");
  const { values } = parseArgs({
    args,
    options: { run: stringOption, format: stringOption, ratings: stringOption },
  });
  if (values.format && values.format !== "html") throw Error("Only HTML reports are supported");
  generate(join(root, "runs", z.uuid().parse(values.run)), values.ratings);
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  switch (cmd) {
    case "prepare-upstream":
      parseArgs({ args });
      return (await import("./upstream.js")).prepareUpstream();
    case "doctor":
      return doctor(args);
    case "plan": {
      const { plan } = await import("./planning.js");
      console.log(JSON.stringify(plan(planOptions(args)), null, 2));
      break;
    }
    case "run":
      return run(args);
    case "report":
      return report(args);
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
