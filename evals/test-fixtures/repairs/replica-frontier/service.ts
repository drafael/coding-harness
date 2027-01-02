import type { Change, Contract } from "./contract.ts";
import { relation } from "./vector.ts";
export const service: Contract = (base, pages) => {
  const groups = new Map<string, Change[]>();
  for (const raw of [...base, ...pages.flat()]) {
    const { space, key, op, body } = raw;
    const vector = "clock" in raw ? raw.clock : { [raw.device]: raw.seq };
    const clock = Object.fromEntries(Object.entries(vector).filter(([, v]) => v !== 0));
    const id = JSON.stringify([space, key]);
    if (!groups.has(id)) groups.set(id, []);
    if (!groups.get(id)!.some((x) => x.op === op))
      groups.get(id)!.push({ space, key, op, body, clock });
  }
  return [...groups.values()].flatMap((rows) =>
    rows
      .filter(
        (a) =>
          !rows.some((b) => {
            const rel = relation(a.clock, b.clock);
            if (rel !== "same") return rel === "before";
            if ((a.body === null) !== (b.body === null)) return b.body === null;
            return a.op < b.op;
          }),
      )
      .sort((a, b) => (a.op < b.op ? -1 : 1)),
  );
};
