const {preview}=await import('./client.ts');
return preview(new Map([['b',['a']],['d',['c']],['a',['d']]]),new Map([['c',['b']],['q',['q']]]),Object.freeze(['a','a','gone']))