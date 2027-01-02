import { factory, type Settings } from "./contract.ts";
import { merge } from "./merge.ts";
import type { Contract } from "./contract.ts";
export const service: Contract = (p, k, o) => {
  const seen = new Set<string>();
  function walk(name: string): Settings {
    if (!Object.hasOwn(p, name)) throw new RangeError("missing:" + name);
    if (seen.has(name)) throw new RangeError("cycle:" + name);
    seen.add(name);
    const l = p[name]!;
    return merge(l.parent === undefined ? factory : walk(l.parent), l);
  }
  return merge(walk(k), o);
};
