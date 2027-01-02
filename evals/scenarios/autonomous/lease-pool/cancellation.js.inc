let calls=0;const closed=[];const p=run(async label=>({label,n:++calls}),r=>closed.push(r.n));
const a=p.acquire('k'),b=p.acquire('k'),c=p.acquire('k');const reason=a.ready.catch(e=>e.message);a.cancel();a.cancel();const x=await b.ready,y=await c.ready;
b.cancel();x.release();x.release();const before=closed.slice();const z=await p.acquire('k').ready;y.release();z.release();const fresh=await p.acquire('k').ready;fresh.release();
return [await reason,x!==y,x.value===y.value,y.value===z.value,before,calls,closed]