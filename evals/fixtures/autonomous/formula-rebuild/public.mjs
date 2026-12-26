import { run } from './consumer.ts';
export async function reproduce() {const sheet=run(()=>{});sheet.apply([['a',1],['b',['a']],['c',['b','b']]]);sheet.apply([['a',3]]);return sheet.read('c')
}