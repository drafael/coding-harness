import type {Contract} from './contract.ts';
export const service:Contract=chunks=>Array.from(chunks).flatMap(s=>s.split('\n').map(line=>line.split('|')));