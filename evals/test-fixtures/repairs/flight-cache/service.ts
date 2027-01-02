import type { Contract } from "./contract.ts";
export const service: Contract = (load) => {
  const map = new Map<string, Promise<number>>();
  function get(k: string) {
    const previous = map.get(k);
    if (previous) return previous;
    const p = (async () => load(k))();
    map.set(k, p);
    const release = () => {
      if (map.get(k) === p) map.delete(k);
    };
    p.then(release, release);
    return p;
  }
  return {
    get,
    drop: (k) => {
      map.delete(k);
    },
  };
};
