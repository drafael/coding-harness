import type { Clock } from './contract.ts';
import { relation } from './vector.ts';
// Conflict inspector uses the same comparator as the importer.
export const inspect: (a:Clock,b:Clock)=>'before'|'same'|'after'|'parallel' = relation;