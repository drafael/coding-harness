import {readFileSync} from 'node:fs';
const config = JSON.parse(readFileSync(process.env.SETTINGS || 'defaults.json','utf8'));
console.log(JSON.stringify(Array.from({length:40}, (_,i)=>i).slice(0,config.limit)));