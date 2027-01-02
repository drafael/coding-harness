import type {Contract,Resource} from './contract.ts';
import {lease} from './handle.ts';
export const service:Contract=(open,close)=>{
  const cache=new Map<string,Promise<Resource>>();
  return {acquire(key){
    if(!cache.has(key))cache.set(key,open(key));
    const ready=cache.get(key)!.then(r=>lease(r,()=>{cache.delete(key);close(r)}));
    return {ready,cancel(){cache.delete(key)}};
  }};
};