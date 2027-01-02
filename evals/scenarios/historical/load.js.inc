load(url,ctx,next){
  if(url.endsWith('-delivery.test.ts'))return {format:'module',source:stripTypeScriptTypes(__SOURCE__),shortCircuit:true};
  return next(url,ctx);
}