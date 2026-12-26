import {EventEmitter} from "node:events";
const bus = new EventEmitter(), out = [];
function second(n) { out.push("B" + n); }
bus.once("go", n => {
  out.push("A" + n);
  bus.off("go", second);
  bus.on("go", k => out.push("C" + k));
  bus.emit("go", n + 1);
});
bus.on("go", second);
bus.emit("go", 1);
bus.emit("go", 3);
console.log(JSON.stringify(out));