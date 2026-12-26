const {recover}=await import('./client.ts');const log=[],err={};let live=true;
const q=[{id:'1',sent:true},{id:'2',sent:false}];
const io={send(k,id){log.push('s'+id);throw err},async commit(k,id){log.push('c'+id)}};
const ok=await recover('k',q,io,()=>live).catch(e=>e===err);
io.send=async()=>{live=false;throw err};await recover('k',q,io,()=>live);return [ok,log,q]