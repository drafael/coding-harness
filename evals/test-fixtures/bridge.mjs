import register, { toolNames } from "../src/pi-tools.ts";
let beforeTurn;
register({
  registerTool() {},
  getActiveTools() {
    return process.argv.includes("--extra")
      ? [...toolNames, "bash"]
      : toolNames;
  },
  on(event, fn) {
    if (event === "context") beforeTurn = fn;
  },
});
beforeTurn();
process.stdout.write("first");
beforeTurn();
process.stdout.write("second");
