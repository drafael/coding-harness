import type {Contract} from './contract.ts';
import {compare} from './order.ts';
export const service:Contract=(rows,limit,after)=>{
 const page=rows.filter(r=>!after||compare([r[0],r[1]],after)>0).slice(0,limit).filter(r=>!r[2]);
 const last=page.at(-1);return {ids:page.map(r=>r[1]),next:last?[last[0],last[1]]:null};
};