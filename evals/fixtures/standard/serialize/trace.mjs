const log = [];
const data = { b: undefined, 4: "four", 2: "two", x: [undefined,NaN,{toJSON(k){ log.push("json:"+k); return 9; }}] };
const text = JSON.stringify(data,(k,v) => { log.push(k); return k === "1" ? undefined : v; });
console.log(JSON.stringify([log,JSON.parse(text)]));