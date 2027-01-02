import type {Contract,Cell} from './contract.ts';
import {dirty} from './invalidate.ts';
export const service:Contract=computed=>{
  const cells=new Map<string,Cell>(),values=new Map<string,number>();
  function edges(){return new Map([...cells].flatMap(([k,v])=>typeof v==='number'?[]:[[k,v] as const]))}
  return {read:id=>values.get(id)??null,apply(batch){
    const before=edges();
    for(const [k,v] of batch)if(v===null)cells.delete(k);else cells.set(k,v);
    for(const id of dirty(before,edges(),batch.map(([k])=>k))){
      const c=cells.get(id);
      if(c===undefined)values.delete(id);
      else if(typeof c==='number')values.set(id,c);
      else {values.set(id,c.reduce((s,k)=>s+(values.get(k)??0),0));computed(id)}
    }
  }};
};