import type { Contract } from "./contract.ts";
import { dirty } from "./invalidate.ts";
export const service: Contract = (computed) => {
  const refs = new Map<string, string[]>(),
    literals = new Map<string, number>(),
    values = new Map<string, number | null>();
  function resolve(k: string): number | null {
    if (values.has(k)) return values.get(k)!;
    const formula = refs.get(k);
    if (!formula) return literals.get(k) ?? null;
    values.set(k, null);
    let n = 0;
    for (const key of formula) {
      const v = resolve(key);
      if (v === null) return null;
      n += v;
    }
    values.set(k, n);
    computed(k);
    return n;
  }
  return {
    apply(batch) {
      const before = new Map(refs);
      for (const [k, v] of batch) {
        refs.delete(k);
        literals.delete(k);
        if (typeof v === "number") literals.set(k, v);
        else if (v !== null) refs.set(k, [...v]);
      }
      const changed = dirty(
        before,
        refs,
        batch.map(([k]) => k),
      );
      changed.forEach((k) => values.delete(k));
      changed.forEach(resolve);
    },
    read: (k) => values.get(k) ?? literals.get(k) ?? null,
  };
};
