import {lease} from './handle.ts';
import type {Resource,Lease} from './contract.ts';
// The non-pooled thumbnail view still constructs handles directly.
export const handle:(r:Resource,onRelease:()=>void)=>Lease=lease;