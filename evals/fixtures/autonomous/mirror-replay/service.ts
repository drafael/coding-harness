import type { Contract, Entry } from './contract.ts';
import { decode } from './legacy.ts';
export const service:Contract = (snapshot,batches) => {
  const index = new Map<string,Entry>();
  for (const item of [...snapshot,...batches.flat()]) {
    const entry = decode(item);
    if (entry.value === null) index.delete(entry.id);
    else index.set(entry.id,entry);
  }
  return [...index.values()];
};