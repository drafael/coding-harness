import type { Span } from "./contract.ts";
export function normalize(spans: readonly Span[], legacy: boolean): Span[] {
  const out: [number, number][] = [];
  for (const [a, z] of [...spans].sort((x, y) => x[0] - y[0])) {
    const b = z + Number(legacy);
    if (a < 0 || a >= b) throw RangeError();
    const last = out.at(-1);
    if (last && last[1] >= a) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}
