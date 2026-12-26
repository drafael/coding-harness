import type {Resource,Lease} from './contract.ts';
export function lease(value:Resource,onRelease:()=>void):Lease{return {value,release:onRelease}}