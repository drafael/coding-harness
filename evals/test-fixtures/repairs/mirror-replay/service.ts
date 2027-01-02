import type { Contract, Entry } from "./contract.ts";
import { decode } from "./legacy.ts";
export const service: Contract = (base, groups) => {
  const output: Entry[] = [];
  for (const raw of [...base, ...groups.flat()]) {
    const next = decode(raw);
    const i = output.findIndex((x) => x.tenant === next.tenant && x.id === next.id);
    if (i < 0) output.push(next);
    else if (
      next.revision > output[i].revision ||
      (next.revision === output[i].revision && output[i].value !== null)
    )
      output[i] = next;
  }
  return output;
};
