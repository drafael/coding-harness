import { run } from './consumer.ts';
export async function reproduce() {const {source}=await import('./client.ts');const r=id=>({time:1,id,rev:1,label:id});
return (await run(source([[r('b')],[r('a')]],[]),[null,null],2)).items.map(x=>x.id)
}