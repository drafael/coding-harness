import { run } from './consumer.ts';
export async function reproduce() {const e={space:'a',key:'draft',op:'a',clock:{phone:2},body:'edit'};
return run([e],[[{...e,op:'b',clock:{desk:3},body:null}]]).map(x=>x.op);
}