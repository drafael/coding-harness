import type { Row } from "./contract.ts";
export function compare(a: Row, b: Row) {
  return b.time - a.time || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1);
}
