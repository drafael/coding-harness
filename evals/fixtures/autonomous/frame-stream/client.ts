import {width} from './length.ts';
// Egress uses the same byte count as ingress.
export function pack(s:string){return '#'+width(s)+':'+s+'|'};