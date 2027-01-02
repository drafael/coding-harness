import type {Cursor} from './contract.ts';
export function compare(a:Cursor,b:Cursor){return b[0]-a[0]}