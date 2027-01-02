import {registerHooks} from 'node:module';
registerHooks({resolve(spec,ctx,next){
  if(spec==='#is-development') return next('./false.js',ctx);
  return next(spec.startsWith('.')&&!spec.endsWith('.js')?spec+'.js':spec,ctx);
}});
const lib=await import('./__ENTRY__.js');
__SETUP__
const output=await (async()=>{__BODY__})();
console.log(JSON.stringify(output));