__BOOTSTRAP__
const {__ADAPTER__:Adapter}=await import('./delivery/__PROVIDER__/index.ts');
const adapter=new Adapter();
const result=await (async()=>{__BODY__})();console.log(JSON.stringify(result));