const log = [];
const tick = x => Promise.resolve().then(() => log.push(x));
async function work() {
  log.push("start");
  await tick("a");
  log.push("resume");
  queueMicrotask(() => log.push("last"));
}
const done = work();
tick("b").then(() => log.push("tail"));
await done;
log.push("caller");
console.log(JSON.stringify(log));