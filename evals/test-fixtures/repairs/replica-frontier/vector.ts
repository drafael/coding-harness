import type { Clock } from "./contract.ts";
export function relation(a: Clock, b: Clock) {
  const le = (x: Clock, y: Clock) =>
    Object.keys(x).every((k) => x[k] <= (Object.hasOwn(y, k) ? y[k] : 0));
  return le(a, b) ? (le(b, a) ? "same" : "before") : le(b, a) ? "after" : "parallel";
}
