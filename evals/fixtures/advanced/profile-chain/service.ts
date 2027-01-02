import {factory,type Contract} from './contract.ts';
import {merge} from './merge.ts';
export const service:Contract=(profiles,name,override)=>merge(merge(factory,profiles[name]!),override);