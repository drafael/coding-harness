import { run } from './consumer.ts';
export async function reproduce() {const m=(id,block,cost)=>({id,block,cost,risk:1,need:['old'],drop:['old'],add:['new']});
return run(['old'],['new'],[m('unsafe',['old'],1),m('safe',[],3)])
}