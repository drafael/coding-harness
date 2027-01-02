import type { Contract, Span } from "./contract.ts";
import { normalize } from "./ranges.ts";
export const service: Contract = (events, now) => {
  type Hold = { id: string; until: number; range: Span };
  let live: Hold[] = [];
  function expire(t: number) {
    live = live.filter((x) => x.until > t);
  }
  const accepted = events
    .filter((e) => e.at <= now)
    .map((e) => {
      expire(e.at);
      const other = live.filter((h) => h.id !== e.id);
      if (e.ranges.length && e.until <= e.at) return false;
      let next: Span[];
      try {
        next = normalize(e.ranges, !!e.legacy);
      } catch {
        return false;
      }
      if (next.some(([a, b]) => other.some(({ range: [l, r] }) => a < r && l < b))) return false;
      live = other.concat(next.map((range) => ({ range, until: e.until, id: e.id })));
      return true;
    });
  expire(now);
  live.sort((x, y) => x.range[0] - y.range[0]);
  return { accepted, holds: live.map(({ id, range }) => [id, ...range]) };
};
