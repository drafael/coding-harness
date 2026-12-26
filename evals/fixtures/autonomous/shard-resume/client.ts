import type {Row,Read} from './contract.ts';
import {compare} from './order.ts';
export const order:(a:Row,b:Row)=>number=compare;
// Tokens belong to one shard. No offset arithmetic in application code.
export function source(pages:Row[][],log:string[]):Read {
  return async(i,key)=>{
    const n=key===null?0:pages[i].findIndex((_,j)=>key===i+'@'+j)+1;
    if(key!==null && !n)throw Error('unknown token');
    log.push(i+':'+n);
    return pages[i][n]?{row:Object.freeze(pages[i][n]),next:i+'@'+n}:null;
  };
}