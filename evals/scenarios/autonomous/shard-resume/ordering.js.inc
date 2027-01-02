const {order}=await import('./client.ts');const e={},log=[];const read=async()=>{log.push(1);throw e};const cursor=Object.freeze(['']);
const r=(id,time=9)=>({id,time,rev:1,label:''});
const zero=await run(read,cursor,0);const caught=await run(read,cursor,1).catch(x=>x===e);
return [zero,caught,log,Math.sign(order(r('Z'),r('a'))),Math.sign(order(r('x',10),r('x'))),order(r('a'),{...r('a'),rev:7})===0]