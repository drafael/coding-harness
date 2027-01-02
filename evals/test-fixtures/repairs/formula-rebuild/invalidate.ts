import type { Edges } from "./contract.ts";
export function dirty(before: Edges, after: Edges, ids: readonly string[]) {
  const used = new Set(ids);
  const edges = [...before, ...after];
  for (const k of used) for (const [id, refs] of edges) if (refs.includes(k)) used.add(id);
  return [...used].sort();
}
