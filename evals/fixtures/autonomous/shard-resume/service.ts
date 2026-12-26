import type {Contract,Row} from './contract.ts';
import {compare} from './order.ts';
export const service:Contract=async(read,start,limit)=>{
  const cursors=[...start],items:Row[]=[];
  async function load(i:number){const page=await read(i,cursors[i]);if(page)cursors[i]=page.next;return page}
  const heads=await Promise.all(cursors.map((_,i)=>load(i)));
  while(items.length<limit){
    const first=heads.flatMap((h,i)=>h?[{i,...h}]:[]).sort((a,b)=>compare(a.row,b.row))[0];
    if(!first)break;
    if(!first.row.gone)items.push(first.row);
    heads[first.i]=await load(first.i);
  }
  return {items,cursors};
};