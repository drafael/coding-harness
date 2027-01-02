import type { Resource, Lease } from "./contract.ts";
export function lease(value: Resource, onRelease: () => void): Lease {
  let done = false;
  return {
    value,
    release() {
      if (done) return;
      done = true;
      onRelease();
    },
  };
}
