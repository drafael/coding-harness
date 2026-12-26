import type {Span} from './contract.ts';
export function normalize(input:readonly Span[],legacy:boolean):Span[]{
  return input.map(([a,b])=>[a,b]);
}