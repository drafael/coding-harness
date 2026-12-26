__BOOTSTRAP__
import {run} from 'node:test';
const results=[];
for await(const e of run({isolation:'none',files:[__PATH__]})){
  if(e.type==='test:pass'&&!e.data.skip&&!e.data.todo)results.push(e.data.name);
  if(e.type==='test:fail')results.push('FAILED: '+e.data.name);
}
console.log(JSON.stringify(results));