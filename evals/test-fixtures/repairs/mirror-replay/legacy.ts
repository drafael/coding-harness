import type { Entry, Legacy } from "./contract.ts";
export function decode(e: Entry | Legacy): Entry {
  return "seq" in e
    ? { tenant: e.owner, id: e.key, revision: e.seq, value: e.text ?? null }
    : { ...e };
}
