import type { Contract } from "./contract.ts";
import { drain } from "./drain.ts";
export const service: Contract = (send) => {
  const jobs = new Map<string, string[]>(),
    active = new Map<string, Promise<void>>();
  function queue(t: string) {
    if (!jobs.has(t)) jobs.set(t, []);
    return jobs.get(t)!;
  }
  return {
    push(t, j) {
      queue(t).push(j);
    },
    flush(t) {
      const old = active.get(t);
      if (old) return old;
      const work = Promise.resolve()
        .then(() => drain(queue(t), (j) => send(t, j)))
        .finally(() => active.delete(t));
      active.set(t, work);
      return work;
    },
  };
};
