const fs = require("node:fs");
const args = process.argv;
if (args.includes("--version")) console.log("1.0.0");
else if (args.includes("--help"))
  console.log(
    "--no-tools --no-session --no-mcp --no-extensions --thinking --offline --tools --extension --no-builtin-tools",
  );
else if (args.includes("--list-models")) console.log("openai-codex gpt-6-test");
else if (args.includes("--print")) {
  const bridge = args[args.indexOf("--extension") + 1];
  fs.appendFileSync(
    process.env.PI_CODING_AGENT_DIR + "/requests",
    fs.readFileSync(bridge),
  );
  fs.appendFileSync(__filename, "\n// changed");
  console.log(JSON.stringify({ type: "error", message: "offline fixture" }));
}
