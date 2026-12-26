const {source}=await import('./client.ts');const r=time=>({time,id:'x',rev:0,label:''});const log=[];
const read=source([[r(9),r(7)],[r(8),r(6)]],log);const p=await run(read,Object.freeze([null,null]),1);const first=log.splice(0).sort();
const q=await run(read,Object.freeze(p.cursors),2);return [p.cursors,first,q.items.map(x=>x.time),q.cursors,log.sort()]