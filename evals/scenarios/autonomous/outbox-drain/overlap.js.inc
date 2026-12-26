const log=[];let release,notify;const gate=new Promise(r=>release=r),started=new Promise(r=>notify=r);
const a=run(async(t,j)=>{log.push(t+j);if(j==='1'){notify();await gate}});
const b=run(async(t,j)=>{log.push('other'+j)});
a.push('x','1');a.push('x','2');const p=a.flush('x');await started;
const second=a.flush('x');a.push('x','3');a.push('y','4');b.push('x','5');
await a.flush('y');await b.flush('x');const before=log.slice();release();await p;
return [p===second,before,log]