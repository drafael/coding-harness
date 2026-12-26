import { run } from './consumer.ts';
export async function reproduce() {
  const old={tenant:'w',id:'1',revision:3,value:'stale'};
  return run([old],[[{owner:'w',key:'1',seq:4},old,{owner:'e',key:'1',seq:0,text:''}]]);
}