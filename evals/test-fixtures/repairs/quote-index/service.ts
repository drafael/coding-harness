import type { Contract } from "./contract.ts";
export const service: Contract = (rows) => {
  const data = new Map<string, [number, number][]>();
  for (const [s, t, v] of rows) {
    if (!data.has(s)) data.set(s, []);
    data.get(s)!.push([t, v]);
  }
  for (const list of data.values()) list.sort((a, b) => a[0] - b[0]);
  return (s, t) => {
    const a = data.get(s) ?? [];
    let l = 0,
      r = a.length;
    while (l < r) {
      const m = (l + r) >>> 1;
      if (a[m]![0] <= t) l = m + 1;
      else r = m;
    }
    return a[l - 1]?.[1] ?? null;
  };
};
