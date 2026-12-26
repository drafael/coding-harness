import type {Move} from './contract.ts';
import {apply} from './transition.ts';
// Used independently in a dry run. Flags are opaque, not comma-separated.
export const preview:(state:readonly string[],move:Move)=>string[]|null=apply;