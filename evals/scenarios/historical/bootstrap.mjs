import {registerHooks,stripTypeScriptTypes} from 'node:module';
const io='data:text/javascript,'+encodeURIComponent(__IO__);
registerHooks({resolve(spec,ctx,next){
  if(spec==='../../src/process.js'||(spec==='node:fs/promises'&&ctx.parentURL?.endsWith('-delivery.test.ts')))return {url:io,shortCircuit:true};
  return next(spec.startsWith('.')&&spec.endsWith('.js')?spec.slice(0,-3)+'.ts':spec,ctx);
},__LOADER__});