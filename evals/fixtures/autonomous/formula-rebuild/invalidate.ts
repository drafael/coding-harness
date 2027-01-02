import type {Edges} from './contract.ts';
export function dirty(before:Edges,after:Edges,ids:readonly string[]){
  const found=new Set(ids);
  for(const [id,refs] of after) if(refs.some(k=>ids.includes(k)))found.add(id);
  return [...found].sort();
}