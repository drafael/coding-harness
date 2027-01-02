import type { Contract, Read, Row } from "./contract.ts";
import { compare } from "./order.ts";
export const service: Contract = async (read, start, limit) => {
  const cursors = [...start],
    items: Row[] = [];
  const heads = new Map<number, Awaited<ReturnType<Read>>>();
  while (items.length < limit) {
    for (const [i, token] of cursors.entries())
      if (!heads.has(i)) heads.set(i, await read(i, token));
    const rows = [...heads]
      .flatMap(([i, p]) => (p ? [{ i, ...p }] : []))
      .sort(
        (a, b) =>
          compare(a.row, b.row) ||
          b.row.rev - a.row.rev ||
          Number(!!b.row.gone) - Number(!!a.row.gone) ||
          a.i - b.i,
      );
    if (!rows.length) break;
    const best = rows[0].row;
    if (!best.gone) items.push(best);
    for (const h of rows)
      if (compare(h.row, best) === 0) {
        cursors[h.i] = h.next;
        heads.delete(h.i);
      }
  }
  return { items, cursors };
};
