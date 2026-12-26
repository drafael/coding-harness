const seen=[];const err={};const b=run((t,j)=>{seen.push(j);if(seen.length===2)throw err;return Promise.resolve()});
await b.flush('q');for(const j of ['a','b','b'])b.push('q',j);
const first=b.flush('q');const rejected=await first.then(()=>false,e=>e===err);
const n=seen.length;const retry=b.flush('q');await retry;await b.flush('q');
return [rejected,n,first!==retry,seen]