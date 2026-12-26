const {preview}=await import('./client.ts');
const data=Object.freeze([[9,10**12],[0,0],[1,3],[2,8]].map(Object.freeze));
return [preview(data,true),...[[-1,3],[3,3],[5,2]].map(s=>{try{preview([s],false);return false}catch(e){return e instanceof RangeError}})]