const {inspect}=await import('./client.ts');
const a=Object.assign(Object.create({stale:9}),{x:1});
return [inspect(a,{x:1,z:0}),inspect({x:1,y:1},{x:1}),inspect({},{['__proto__']:1}),inspect({x:3},{x:2,y:7})]