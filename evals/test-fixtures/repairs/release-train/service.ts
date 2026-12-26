import type { Contract } from "./contract.ts";
import { apply } from "./transition.ts";
export const service: Contract = (start, goal, moves) => {
  type Route = { flags: string[]; cost: number; path: string[] };
  const order = (a: Route, b: Route) => {
    const diff = a.cost - b.cost || a.path.length - b.path.length;
    if (diff) return diff;
    for (const [i, id] of a.path.entries()) if (id !== b.path[i]) return id < b.path[i] ? -1 : 1;
    return 0;
  };
  const target = JSON.stringify([...new Set(goal)].sort());
  for (const risk of [...new Set([0, ...moves.map((m) => m.risk)])].sort((a, b) => a - b)) {
    const queue: Route[] = [{ flags: [...new Set(start)].sort(), cost: 0, path: [] }];
    const done = new Set<string>();
    while (queue.length) {
      const { flags, cost, path } = queue.sort(order).shift()!;
      const key = JSON.stringify(flags);
      if (key === target) return path;
      if (done.has(key)) continue;
      done.add(key);
      for (const move of moves)
        if (move.risk <= risk) {
          const next = apply(flags, move);
          if (next) queue.push({ flags: next, cost: cost + move.cost, path: path.concat(move.id) });
        }
    }
  }
  return null;
};
