export const log=[];
export const tick=s=>Promise.resolve().then(()=>{log.push(s)});
export async function* source(mode){
 try{log.push('open');yield 1;await tick('step');if(mode==='fault')throw Error('read');yield 2;}
 finally{log.push('closing');await tick('flush');if(mode==='flush-error')throw Error('write');log.push('closed')}
}