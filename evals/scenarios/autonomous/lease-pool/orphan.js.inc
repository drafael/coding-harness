const resolvers=[],log=[];const p=run(()=>new Promise(r=>resolvers.push(r)),r=>log.push(r.label));
const a=p.acquire('k');const cancelled=a.ready.catch(e=>e.message);a.cancel();const reason=await cancelled;
const b=p.acquire('k');resolvers[1]({label:'new'});const h=await b.ready;resolvers[0]({label:'old'});await new Promise(setImmediate);
const other=await p.acquire('k').ready;h.release();other.release();return [reason,h.value===other.value,resolvers.length,log]