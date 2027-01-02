import type { Contract } from "./contract.ts";
export const service: Contract = (initial) => {
  let b = { ...initial },
    seen = new Map<string, string>();
  return {
    snapshot: () => ({ ...b }),
    post(batch) {
      const next = { ...b },
        ids = new Map(seen);
      for (const entry of batch) {
        const [id, a, c, n] = entry,
          key = JSON.stringify(entry);
        if (ids.has(id)) {
          if (ids.get(id) !== key) return false;
          continue;
        }
        if (
          !Number.isInteger(n) ||
          n <= 0 ||
          !Object.hasOwn(next, a) ||
          !Object.hasOwn(next, c) ||
          a === c ||
          next[a]! < n
        )
          return false;
        next[a]! -= n;
        next[c]! += n;
        ids.set(id, key);
      }
      seen = ids;
      b = next;
      return true;
    },
  };
};
