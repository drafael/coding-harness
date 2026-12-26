import type { Cursor } from "./contract.ts";
export function compare(a: Cursor, b: Cursor) {
  return b[0] - a[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0);
}
