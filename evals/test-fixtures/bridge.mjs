import register, { toolNames } from "../src/pi-tools.ts";
let beforeTurn;
let shutdown;
register({
  registerTool() {},
  getActiveTools() {
    return process.argv.includes("--extra")
      ? [...toolNames, "bash"]
      : toolNames;
  },
  on(event, fn) {
    if (event === "context") beforeTurn = fn;
    if (event === "session_shutdown") shutdown = fn;
  },
});
beforeTurn();
process.stdout.write("first");
if (process.argv.includes("--disconnect")) {
  // Keep the simulated worker busy until the parent closes its IPC channel.
  setInterval(() => {}, 1000);
} else if (process.argv.includes("--shutdown")) {
  shutdown?.();
} else {
  beforeTurn();
  process.stdout.write("second");
}
