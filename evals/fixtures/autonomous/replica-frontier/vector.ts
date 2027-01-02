import type { Clock } from './contract.ts';
const ticks=(c:Clock)=>Object.values(c).reduce((a,b)=>a+b,0);
export function relation(a:Clock,b:Clock):'before'|'same'|'after'|'parallel'{
  return ticks(a)===ticks(b)?'same':ticks(a)<ticks(b)?'before':'after';
}