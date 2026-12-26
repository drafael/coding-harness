import type {Contract} from './contract.ts';
import {apply} from './transition.ts';
export const service:Contract=(start,goal,moves)=>{
  const queue=[{state:[...start],path:[] as string[],cost:0}];const seen=new Set<string>();
  while(queue.length){
    queue.sort((a,b)=>a.cost-b.cost);
    const {state,path,cost}=queue.shift()!;
    if(goal.every(x=>state.includes(x)))return path;
    if(seen.has(state.join()))continue;seen.add(state.join());
    for(const m of moves){const next=apply(state,m);if(next)queue.push({state:next,path:[...path,m.id],cost:cost+m.cost})}
  }
  return null;
};