import { run } from './consumer.ts';
export async function reproduce() {const log=[];let offline=true;const b=run({send:async()=>log.push('send'),commit:async()=>{log.push('commit');if(offline)throw Error()}});
b.put('a','1');await b.flush('a').catch(()=>{});offline=false;await b.flush('a');return log;
}