import type { Contract, Lease, Resource } from "./contract.ts";
import { lease } from "./handle.ts";
export const service: Contract = (open, close) => {
  type Entry = { count: number; opening: Promise<Resource>; resource?: Resource };
  const map = new Map<string, Entry>();
  return {
    acquire(k) {
      let entry = map.get(k);
      if (!entry) {
        const { promise, resolve, reject } = Promise.withResolvers<Resource>();
        const fresh: Entry = { count: 0, opening: promise };
        map.set(k, fresh);
        entry = fresh;
        promise.then(
          (r) => {
            fresh.resource = r;
            if (!fresh.count) close(r);
          },
          () => {
            if (map.get(k) === fresh) map.delete(k);
          },
        );
        try {
          resolve(open(k));
        } catch (e) {
          reject(e);
        }
      }
      const e = entry;
      e.count++;
      function drop() {
        if (--e.count === 0) {
          if (map.get(k) === e) map.delete(k);
          if (e.resource) close(e.resource);
        }
      }
      const { promise, resolve, reject } = Promise.withResolvers<Lease>();
      let pending = true;
      e.opening.then(
        (r) => {
          if (pending) {
            pending = false;
            resolve(lease(r, drop));
          }
        },
        (err) => {
          pending = false;
          reject(err);
        },
      );
      return {
        ready: promise,
        cancel() {
          if (pending) {
            pending = false;
            drop();
            reject(Error("cancelled"));
          }
        },
      };
    },
  };
};
