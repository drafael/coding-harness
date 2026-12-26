import type { State } from "./contract.ts";
import type { Contract } from "./contract.ts";
export const service: Contract = (start, goal, allowed, edges) => {
  const valid = new Set(allowed.map((s) => JSON.stringify(s))),
    q: [State, number[]][] = [[start, []]];
  for (const [s, path] of q) {
    if (!valid.delete(JSON.stringify(s))) continue;
    if (s[0] === goal[0] && s[1] === goal[1]) return path;
    edges.forEach(([k, from, to], i) => {
      if (s[k] === from) {
        const copy: [string, string] = [...s];
        copy[k] = to;
        q.push([copy, [...path, i]]);
      }
    });
  }
  return null;
};
