import type {Settings,Layer} from './contract.ts';
export function merge(a:Settings,b:Layer):Settings {
 return {limit:b.limit||a.limit,enabled:b.enabled||a.enabled,tag:b.tag||a.tag};
}