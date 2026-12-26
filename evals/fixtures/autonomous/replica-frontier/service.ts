import type { Contract,Change } from './contract.ts';
import { relation } from './vector.ts';
export const service:Contract=(base,pages)=>{
  const groups=new Map<string,Change[]>();
  for(const row of [...base,...pages.flat()]){
    const e='clock' in row ? row : {...row,clock:{[row.device]:row.seq}};
    const key=e.space+':'+e.key;
    const siblings=groups.get(key)??[];
    const match=siblings.findIndex(x=>relation(x.clock,e.clock)!=='parallel');
    if(match<0) siblings.push(e);
    else if(relation(siblings[match].clock,e.clock)!=='after') siblings[match]=e;
    groups.set(key,siblings);
  }
  return [...groups.values()].flat();
};