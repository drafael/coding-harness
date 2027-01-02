import type {Contract,Span} from './contract.ts';
import {normalize} from './ranges.ts';
export const service:Contract=(events,now)=>{
  const holds=new Map<string,{ranges:Span[];until:number}>();const accepted:boolean[]=[];
  for(const e of events){
    holds.delete(e.id);
    const ranges=normalize(e.ranges,!!e.legacy);
    const conflict=[...holds.values()].some(h=>h.ranges.some(([l,r])=>ranges.some(([a,b])=>a<r && b>l)));
    accepted.push(!conflict);
    if(!conflict)holds.set(e.id,{ranges,until:e.until});
  }
  const rows:[string,number,number][]=[];
  for(const [id,h] of holds)if(h.until>now)for(const [a,b] of h.ranges)rows.push([id,a,b]);
  return {accepted,holds:rows};
};