const out = [];
function* stream(){
  try { yield 1; yield 2; }
  finally { out.push("closing"); yield 3; out.push("closed"); }
}
const iter = stream();
for (const x of iter) { out.push(x); break; }
out.push(iter.next("resume"));
out.push(iter.next());
console.log(JSON.stringify(out));