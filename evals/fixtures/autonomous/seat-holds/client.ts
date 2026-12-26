import type {Span} from './contract.ts';
import {normalize} from './ranges.ts';
// Used to preview the seats on the checkout page.
export const preview:(ranges:readonly Span[],legacy:boolean)=>Span[]=normalize;