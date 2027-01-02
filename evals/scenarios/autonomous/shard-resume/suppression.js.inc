const {source}=await import('./client.ts');const r=(id,rev,label,gone=false)=>({id,time:0,rev,label,gone});
const read=source([[r('a',3,'a'),r('b',1,'b'),r('c',5,'first')],[r('a',3,'del',true),r('b',2,'new'),r('c',5,'second')],[r('b',1,'gone',true)]],[]);
const p=await run(read,[null,null,null],2);return [p.items.map(x=>x.label),p.cursors]