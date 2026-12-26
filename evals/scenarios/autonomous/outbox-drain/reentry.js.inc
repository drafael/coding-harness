const seen=[];let nested;
const box=run(async(t,j)=>{seen.push(j);if(seen.length===1){box.push(t,'added');nested=box.flush(t)}});
box.push('a','first');box.push('a','');const p=box.flush('a');
await p;const atClose=seen.slice();await box.flush('a');return [p===nested,atClose,seen]