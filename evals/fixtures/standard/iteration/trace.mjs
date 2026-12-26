const data = new Map([["a",1],["b",2],["c",3]]);
const log = [];
for (const [k,v] of data) {
  log.push(k+v);
  if (k === "a") {
    data.delete("b"); data.set("b",4); data.set("c",5);
  }
  if (k === "c") { data.set("a",6); data.set("d",7); }
}
console.log(JSON.stringify([log,[...data.values()]]));