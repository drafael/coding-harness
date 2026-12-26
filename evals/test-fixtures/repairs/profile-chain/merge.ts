import { factory, type Settings, type Layer } from "./contract.ts";
export function merge(s: Settings, l: Layer) {
  return {
    limit: l.limit === undefined ? s.limit : (l.limit ?? factory.limit),
    enabled: l.enabled === undefined ? s.enabled : (l.enabled ?? factory.enabled),
    tag: l.tag === undefined ? s.tag : (l.tag ?? factory.tag),
  };
}
