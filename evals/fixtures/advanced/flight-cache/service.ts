import type {Contract} from './contract.ts';
export const service:Contract=load=>{
 const pending=new Map<string,Promise<number>>();
 return {get(key){const p=pending.get(key)??load(key).then(v=>{pending.delete(key);return v});pending.set(key,p);return p},drop(key){pending.delete(key)}};
};