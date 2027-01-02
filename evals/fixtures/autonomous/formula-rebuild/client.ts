import type {Edges} from './contract.ts';
import {dirty} from './invalidate.ts';
// The preview needs the same invalidation set before the sheet is modified.
export const preview:(before:Edges,after:Edges,edited:readonly string[])=>string[]=dirty;