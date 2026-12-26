import type {Work} from './contract.ts';
import { drain } from './worker.ts';
// Boot recovery can start from a persisted, sent but uncommitted head.
export const recover:Work=drain;