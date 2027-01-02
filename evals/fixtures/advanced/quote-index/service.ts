import type {Contract} from './contract.ts';
export const service:Contract=rows=>(key,t)=>rows.findLast(([s,time])=>s===key&&time<=t)?.[2]??null;