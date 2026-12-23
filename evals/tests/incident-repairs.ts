// Independent working patches. Applying only the shared module fixes each
// support ticket but leaves a separate application-level regression.
export const incidentRepairs: Record<string, Record<string, string>> = {
  "replica-frontier": {
    "vector.ts": `import type {Clock} from './contract.ts';
export function relation(a:Clock,b:Clock){
  const le=(x:Clock,y:Clock)=>Object.keys(x).every(k=>x[k]<=(Object.hasOwn(y,k)?y[k]:0));
  return le(a,b)?(le(b,a)?'same':'before'):(le(b,a)?'after':'parallel');
}`,
    "service.ts": `import type {Change,Contract} from './contract.ts';import {relation} from './vector.ts';
export const service:Contract=(base,pages)=>{
  const groups=new Map<string,Change[]>();
  for(const raw of [...base,...pages.flat()]){
    const {space,key,op,body}=raw;
    const vector='clock' in raw?raw.clock:{[raw.device]:raw.seq};
    const clock=Object.fromEntries(Object.entries(vector).filter(([,v])=>v!==0));
    const id=JSON.stringify([space,key]);
    if(!groups.has(id))groups.set(id,[]);
    if(!groups.get(id)!.some(x=>x.op===op))groups.get(id)!.push({space,key,op,body,clock});
  }
  return [...groups.values()].flatMap(rows=>rows.filter(a=>!rows.some(b=>{
    const rel=relation(a.clock,b.clock);
    if(rel!=='same')return rel==='before';
    if((a.body===null)!==(b.body===null))return b.body===null;
    return a.op<b.op;
  })).sort((a,b)=>a.op<b.op?-1:1));
};`,
  },
  "partition-pump": {
    "worker.ts": `import type {Work} from './contract.ts';
export const drain:Work=async(key,q,io,live)=>{
  while(live()&&q.length){
    const h=q[0];
    try{
      if(!h.sent){await io.send(key,h.id);if(!live())return;h.sent=true}
      await io.commit(key,h.id);if(!live())return;q.shift();
    }catch(e){if(live())throw e;return}
  }
};`,
    "service.ts": `import type {Contract,Job} from './contract.ts';import {drain} from './worker.ts';
export const service:Contract=io=>{
  type Owner={jobs:Job[];pending?:Promise<void>};const owners=new Map<string,Owner>();
  function owner(k:string){if(!owners.has(k))owners.set(k,{jobs:[]});return owners.get(k)!}
  return {put(k,id){owner(k).jobs.push({id,sent:false})},revoke(k){owners.delete(k)},flush(k){
    const o=owner(k);return o.pending??=Promise.resolve().then(()=>drain(k,o.jobs,io,()=>owners.get(k)===o)).finally(()=>{delete o.pending});
  }};
};`,
  },
  "seat-holds": {
    "ranges.ts": `import type {Span} from './contract.ts';
export function normalize(spans:readonly Span[],legacy:boolean):Span[]{
  const out:[number,number][]=[];
  for(const [a,z] of [...spans].sort((x,y)=>x[0]-y[0])){
    const b=z+Number(legacy);if(a<0||a>=b)throw RangeError();
    const last=out.at(-1);if(last&&last[1]>=a)last[1]=Math.max(last[1],b);else out.push([a,b]);
  }
  return out;
}`,
    "service.ts": `import type {Contract,Span} from './contract.ts';import {normalize} from './ranges.ts';
export const service:Contract=(events,now)=>{
  type Hold={id:string;until:number;range:Span};let live:Hold[]=[];
  function expire(t:number){live=live.filter(x=>x.until>t)}
  const accepted=events.filter(e=>e.at<=now).map(e=>{
    expire(e.at);const other=live.filter(h=>h.id!==e.id);
    if(e.ranges.length&&e.until<=e.at)return false;
    let next:Span[];try{next=normalize(e.ranges,!!e.legacy)}catch{return false}
    if(next.some(([a,b])=>other.some(({range:[l,r]})=>a<r&&l<b)))return false;
    live=other.concat(next.map(range=>({range,until:e.until,id:e.id})));return true;
  });
  expire(now);live.sort((x,y)=>x.range[0]-y.range[0]);
  return {accepted,holds:live.map(({id,range})=>[id,...range])};
};`,
  },
  "shard-resume": {
    "order.ts": `import type {Row} from './contract.ts';
export function compare(a:Row,b:Row){return b.time-a.time||(a.id===b.id?0:a.id<b.id?-1:1)}`,
    "service.ts": `import type {Contract,Read,Row} from './contract.ts';import {compare} from './order.ts';
export const service:Contract=async(read,start,limit)=>{
  const cursors=[...start],items:Row[]=[];
  const heads=new Map<number,Awaited<ReturnType<Read>>>();
  while(items.length<limit){
    for(const [i,token] of cursors.entries())if(!heads.has(i))heads.set(i,await read(i,token));
    const rows=[...heads].flatMap(([i,p])=>p?[{i,...p}]:[]).sort((a,b)=>compare(a.row,b.row)||b.row.rev-a.row.rev||Number(!!b.row.gone)-Number(!!a.row.gone)||a.i-b.i);
    if(!rows.length)break;
    const best=rows[0].row;
    if(!best.gone)items.push(best);
    for(const h of rows)if(compare(h.row,best)===0){cursors[h.i]=h.next;heads.delete(h.i)}
  }
  return {items,cursors};
};`,
  },
  "formula-rebuild": {
    "invalidate.ts": `import type {Edges} from './contract.ts';
export function dirty(before:Edges,after:Edges,ids:readonly string[]){
  const used=new Set(ids);const edges=[...before,...after];
  for(const k of used)for(const [id,refs] of edges)if(refs.includes(k))used.add(id);
  return [...used].sort();
}`,
    "service.ts": `import type {Contract} from './contract.ts';import {dirty} from './invalidate.ts';
export const service:Contract=computed=>{
  const refs=new Map<string,string[]>(),literals=new Map<string,number>(),values=new Map<string,number|null>();
  function resolve(k:string):number|null{
    if(values.has(k))return values.get(k)!;
    const formula=refs.get(k);if(!formula)return literals.get(k)??null;
    values.set(k,null);let n=0;
    for(const key of formula){const v=resolve(key);if(v===null)return null;n+=v}
    values.set(k,n);computed(k);return n;
  }
  return {apply(batch){
    const before=new Map(refs);
    for(const [k,v] of batch){refs.delete(k);literals.delete(k);if(typeof v==='number')literals.set(k,v);else if(v!==null)refs.set(k,[...v])}
    const changed=dirty(before,refs,batch.map(([k])=>k));
    changed.forEach(k=>values.delete(k));changed.forEach(resolve);
  },read:k=>values.get(k)??literals.get(k)??null};
};`,
  },
  "frame-stream": {
    "length.ts": `export function width(text:string){
  let n=0;for(const s of text){const cp=s.codePointAt(0)!;
    if(cp>=0xd800&&cp<=0xdfff)throw RangeError();
    n+=cp<128?1:cp<2048?2:cp<65536?3:4;
  }return n;
}`,
    "service.ts": `import type {Contract,Event} from './contract.ts';import {width} from './length.ts';
export const service:Contract=()=>{
  let mode='start',pending='',data='',header='',remaining=0;
  return {push(chunk,final=false){
    const out:Event[]=[];
    function emit(){out.push({value:data});data=header='';mode='start'}
    const text=pending+chunk;pending='';
    try{
      for(let i=0;i<text.length&&mode!=='bad';){
        const n=text.codePointAt(i)!;
        if(i===text.length-1&&n>=0xd800&&n<=0xdbff){pending=text[i];break}
        const c=String.fromCodePoint(n),bytes=width(c);i+=c.length;
        if(mode==='start'&&c==='#'){mode='size';continue}
        if(mode==='size'){
          if(c===':'&&header){remaining=Number(header);mode=remaining?'body':'end'}
          else if(/[0-9]/.test(c)&&header.length<6&&header!=='0')header+=c;
          else throw Error();
        }else if(mode==='body'){
          data+=c;remaining-=bytes;if(remaining<0)throw Error();if(!remaining)mode='end';
        }else if(mode==='end'){
          if(c!=='|')throw Error();emit();
        }else if(mode==='escape'){data+=c;mode='legacy'}
        else if(c==='|')emit();
        else if(c.charCodeAt(0)===92)mode='escape';
        else {mode='legacy';data+=c}
      }
    }catch{out.push({error:'invalid'});mode='bad'}
    if(final){if(mode!=='bad'&&(mode!=='start'||pending))out.push({error:'incomplete'});mode='start';pending=data=header=''}
    return out;
  }};
};`,
  },
  "lease-pool": {
    "handle.ts": `import type {Resource,Lease} from './contract.ts';
export function lease(value:Resource,onRelease:()=>void):Lease{
  let done=false;return {value,release(){if(done)return;done=true;onRelease()}};
}`,
    "service.ts": `import type {Contract,Lease,Resource} from './contract.ts';import {lease} from './handle.ts';
export const service:Contract=(open,close)=>{
  type Entry={count:number;opening:Promise<Resource>;resource?:Resource};const map=new Map<string,Entry>();
  return {acquire(k){
    let entry=map.get(k);
    if(!entry){
      const {promise,resolve,reject}=Promise.withResolvers<Resource>();
      const fresh:Entry={count:0,opening:promise};map.set(k,fresh);entry=fresh;
      promise.then(r=>{fresh.resource=r;if(!fresh.count)close(r)},()=>{if(map.get(k)===fresh)map.delete(k)});
      try{resolve(open(k))}catch(e){reject(e)}
    }
    const e=entry;e.count++;
    function drop(){if(--e.count===0){if(map.get(k)===e)map.delete(k);if(e.resource)close(e.resource)}}
    const {promise,resolve,reject}=Promise.withResolvers<Lease>();let pending=true;
    e.opening.then(r=>{if(pending){pending=false;resolve(lease(r,drop))}},err=>{pending=false;reject(err)});
    return {ready:promise,cancel(){if(pending){pending=false;drop();reject(Error('cancelled'))}}};
  }};
};`,
  },
  "release-train": {
    "transition.ts": `import type {Move} from './contract.ts';
export function apply(state:readonly string[],m:Move){
  if(m.need.some(x=>!state.includes(x))||m.block.some(x=>state.includes(x)))return null;
  return [...new Set([...state.filter(x=>!m.drop.includes(x)),...m.add])].sort();
}`,
    "service.ts": `import type {Contract} from './contract.ts';import {apply} from './transition.ts';
export const service:Contract=(start,goal,moves)=>{
  type Route={flags:string[];cost:number;path:string[]};
  const order=(a:Route,b:Route)=>{
    const diff=a.cost-b.cost||a.path.length-b.path.length;if(diff)return diff;
    for(const [i,id] of a.path.entries())if(id!==b.path[i])return id<b.path[i]?-1:1;
    return 0;
  };
  const target=JSON.stringify([...new Set(goal)].sort());
  for(const risk of [...new Set([0,...moves.map(m=>m.risk)])].sort((a,b)=>a-b)){
    const queue:Route[]=[{flags:[...new Set(start)].sort(),cost:0,path:[]}];const done=new Set<string>();
    while(queue.length){
      const {flags,cost,path}=queue.sort(order).shift()!;const key=JSON.stringify(flags);
      if(key===target)return path;if(done.has(key))continue;done.add(key);
      for(const move of moves)if(move.risk<=risk){
        const next=apply(flags,move);if(next)queue.push({flags:next,cost:cost+move.cost,path:path.concat(move.id)});
      }
    }
  }
  return null;
};`,
  },
};
