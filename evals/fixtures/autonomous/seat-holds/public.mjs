import { run } from './consumer.ts';
export async function reproduce() {return run([{at:0,id:'a',until:5,legacy:true,ranges:[[1,3]]},{at:1,id:'b',until:8,ranges:[[3,6]]}],2)
}