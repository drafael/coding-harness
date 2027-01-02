import { compare } from "./order.ts";
import type { Cursor } from "./contract.ts";
import type { Contract } from "./contract.ts";
export const service: Contract = (rows, limit, after) => {
  const sorted = rows
    .filter((r) => !r[2])
    .map(([t, id]): Cursor => [t, id])
    .filter((c) => !after || compare(c, after) > 0)
    .sort(compare);
  return {
    ids: sorted.slice(0, limit).map((c) => c[1]),
    next: sorted.length > limit ? sorted[limit - 1]! : null,
  };
};
