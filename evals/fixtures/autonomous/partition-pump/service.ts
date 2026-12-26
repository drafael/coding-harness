import type {Contract,Job} from './contract.ts';
import {drain} from './worker.ts';
export const service:Contract=io=>{
  const queues=new Map<string,Job[]>();
  const active=new Map<string,Promise<void>>();
  function queue(k:string){if(!queues.has(k))queues.set(k,[]);return queues.get(k)!}
  return {
    put(k,id){queue(k).push({id,sent:false})},
    revoke(k){queues.delete(k);active.delete(k)},
    flush(k){
      if(!active.has(k)) active.set(k,drain(k,queue(k),io,()=>queues.has(k)).finally(()=>active.delete(k)));
      return active.get(k)!;
    }
  };
};