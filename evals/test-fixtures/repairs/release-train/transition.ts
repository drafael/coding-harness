import type { Move } from "./contract.ts";
export function apply(state: readonly string[], m: Move) {
  if (m.need.some((x) => !state.includes(x)) || m.block.some((x) => state.includes(x))) return null;
  return [...new Set([...state.filter((x) => !m.drop.includes(x)), ...m.add])].sort();
}
