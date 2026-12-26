import type {Row} from './contract.ts';
export function compare(a:Row,b:Row){return b.time-a.time || b.id.localeCompare(a.id)}