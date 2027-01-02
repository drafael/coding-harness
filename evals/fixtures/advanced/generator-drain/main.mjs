import {source,tick,log} from './source.mjs';
async function read(mode){
 try{for await(const n of source(mode)){log.push(n);void tick('queued'+n);if(mode==='break'||mode==='flush-error')break}return 'ok'}
 catch(e){return e.message}finally{await tick('done')}
}
const p=read(process.argv[2]);void tick('peer');log.push(await p);console.log(JSON.stringify(log));