import type { Contract, Job } from "./contract.ts";
import { drain } from "./worker.ts";
export const service: Contract = (io) => {
  type Owner = { jobs: Job[]; pending?: Promise<void> };
  const owners = new Map<string, Owner>();
  function owner(k: string) {
    if (!owners.has(k)) owners.set(k, { jobs: [] });
    return owners.get(k)!;
  }
  return {
    put(k, id) {
      owner(k).jobs.push({ id, sent: false });
    },
    revoke(k) {
      owners.delete(k);
    },
    flush(k) {
      const o = owner(k);
      return (o.pending ??= Promise.resolve()
        .then(() => drain(k, o.jobs, io, () => owners.get(k) === o))
        .finally(() => {
          delete o.pending;
        }));
    },
  };
};
