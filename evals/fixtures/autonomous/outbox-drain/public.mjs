import { run } from './consumer.ts';
export async function reproduce() {
  const calls=[];const box=run(async(t,j)=>{calls.push(j);if(calls.length===1)throw Error('offline')});
  box.push('x','a');box.push('x','b');
  await box.flush('x').catch(()=>{});await box.flush('x');return calls;
}