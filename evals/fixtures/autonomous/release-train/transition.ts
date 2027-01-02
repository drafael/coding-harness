import type {Move} from './contract.ts';
export function apply(state:readonly string[],m:Move){
  if(!m.need.every(x=>state.includes(x)))return null;
  return [...state,...m.add].filter(x=>!m.drop.includes(x)).sort();
}