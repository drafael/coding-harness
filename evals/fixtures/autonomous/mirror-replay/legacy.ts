import type { Entry, Legacy } from './contract.ts';
export function decode(e:Entry|Legacy):Entry {
  if ('revision' in e) return e;
  return {tenant:e.owner,id:e.key,revision:e.seq,value:e.text || null};
}