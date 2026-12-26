const log = [];
async function read(n) {
  try {
    if (n === 0) return Promise.reject("offline");
    return await Promise.reject("invalid");
  } catch (e) { log.push(e); return "fallback"; }
  finally { log.push(n); if (n === 1) return "override"; }
}
for (const n of [0, 1, 2]) log.push(await read(n).catch(e => e));
console.log(JSON.stringify(log));