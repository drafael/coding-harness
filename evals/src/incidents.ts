import type { repair } from "./advanced.js";

// Each incident has two consumers: the application and a read-only client of
// the shared module. Fixing only the visible symptom must not satisfy both.
type Incident = Omit<Parameters<typeof repair>[0], "difficulty"> & {
  client: string;
  guide: string;
  example: string;
  expected: unknown;
};

export const incidents: Incident[] = [
  {
    id: "replica-frontier",
    category: "Migration",
    prompt:
      "Support sees fewer conflicts after the mobile sync upgrade, but restored drafts disappear and a few deleted records return. Repair reconciliation without breaking older clients.",
    contract: `export type Clock = Readonly<Record<string,number>>;
export type Change = {space:string; key:string; op:string; clock:Clock; body:string|null};
export type Old = Omit<Change,'clock'> & {device:string; seq:number};
export type Contract = (base:readonly Change[], pages:readonly (readonly (Change|Old)[])[]) => Change[];`,
    client: `import type { Clock } from './contract.ts';
import { relation } from './vector.ts';
// Conflict inspector uses the same comparator as the importer.
export const inspect: (a:Clock,b:Clock)=>'before'|'same'|'after'|'parallel' = relation;`,
    guide: `Merge the base and pages in encounter order. Legacy device/seq is a single clock component. All components are nonnegative integers; missing means zero. Consider own keys only. A vector is before another iff no component is greater and at least one is smaller. Incomparable vectors are parallel.
Keep the maximal frontier for each exact (space,key) pair, including concurrent live and deleted siblings. Equal vectors collapse: null wins, then greatest op by JS string order. An op identifies one immutable event; duplicate delivery is normal. Later vectors can supersede tombstones.
Output groups in first-seen identity order. Within a group sort surviving siblings by ascending op. Return only Change fields; omit zero components, detach every record and clock, preserve empty strings. Keys, device names and IDs are arbitrary strings. Re-importing pages or splitting a sync into calls must not change the result.`,
    starter: `import type { Contract,Change } from './contract.ts';
import { relation } from './vector.ts';
export const service:Contract=(base,pages)=>{
  const groups=new Map<string,Change[]>();
  for(const row of [...base,...pages.flat()]){
    const e='clock' in row ? row : {...row,clock:{[row.device]:row.seq}};
    const key=e.space+':'+e.key;
    const siblings=groups.get(key)??[];
    const match=siblings.findIndex(x=>relation(x.clock,e.clock)!=='parallel');
    if(match<0) siblings.push(e);
    else if(relation(siblings[match].clock,e.clock)!=='after') siblings[match]=e;
    groups.set(key,siblings);
  }
  return [...groups.values()].flat();
};`,
    helpers: {
      "vector.ts": `import type { Clock } from './contract.ts';
const ticks=(c:Clock)=>Object.values(c).reduce((a,b)=>a+b,0);
export function relation(a:Clock,b:Clock):'before'|'same'|'after'|'parallel'{
  return ticks(a)===ticks(b)?'same':ticks(a)<ticks(b)?'before':'after';
}`,
    },
    example: `const e={space:'a',key:'draft',op:'a',clock:{phone:2},body:'edit'};
return run([e],[[{...e,op:'b',clock:{desk:3},body:null}]]).map(x=>x.op);`,
    expected: ["a", "b"],
    checks: [
      {
        name: "inspector and sparse components",
        driver: `const {inspect}=await import('./client.ts');
const a=Object.assign(Object.create({stale:9}),{x:1});
return [inspect(a,{x:1,z:0}),inspect({x:1,y:1},{x:1}),inspect({},{['__proto__']:1}),inspect({x:3},{x:2,y:7})]`,
        expected: ["same", "after", "before", "parallel"],
      },
      {
        name: "concurrent collapse, replay and deletion priority",
        driver: `const e=(op,clock,body=op)=>({space:'s',key:'k',op,clock,body});
const batch=[e('z',{x:2}),e('c',{y:2}),e('b',{z:1}),e('m',{x:2,y:2}),e('a',{x:2,y:2},null),e('x',{x:2,y:2,t:0})];
const first=run([], [batch]);const replay=run(first,[batch]);
const show=xs=>xs.map(x=>[x.op,x.body]);
return [show(first),show(replay),show(run(replay,[[e('r',{x:3,y:2,z:1}),e('t',{x:3,y:2,z:1}),e('s',{x:3,y:2,z:1})]]))]`,
        expected: [
          [
            ["a", null],
            ["b", "b"],
          ],
          [
            ["a", null],
            ["b", "b"],
          ],
          [["t", "t"]],
        ],
      },
      {
        name: "old wire records and detached restart",
        driver: `const e=Object.freeze({space:'a:b',key:'c',clock:Object.freeze({z:0}),op:'x',body:''});
const l={space:'a',key:'b:c',device:'__proto__',seq:1,body:null,op:'j'};
const rows=run([e],[[l]]);return [rows,rows[0]!==e,rows[0].clock!==e.clock]`,
        expected: [
          [
            { space: "a:b", key: "c", clock: {}, op: "x", body: "" },
            {
              space: "a",
              key: "b:c",
              clock: { ["__proto__"]: 1 },
              op: "j",
              body: null,
            },
          ],
          true,
          true,
        ],
      },
    ],
  },
  {
    id: "partition-pump",
    category: "Async recovery",
    prompt:
      "Consumers report duplicate invoices after a checkpoint outage. A rebalance during delivery can also drop a new owner's first job. Repair the delivery pump and its shared worker.",
    contract: `export type Job={id:string;sent:boolean};
export type IO={send:(key:string,id:string)=>Promise<void>;commit:(key:string,id:string)=>Promise<void>};
export type Work=(key:string,q:Job[],io:IO,live:()=>boolean)=>Promise<void>;
export type Contract=(io:IO)=>{put:(key:string,id:string)=>void;flush:(key:string)=>Promise<void>;revoke:(key:string)=>void};`,
    client: `import type {Work} from './contract.ts';
import { drain } from './worker.ts';
// Boot recovery can start from a persisted, sent but uncommitted head.
export const recover:Work=drain;`,
    guide: `put appends a new job (including duplicate IDs); flush drains that partition's live FIFO, including arrivals during I/O. Never overlap operations for one owner. Other partitions are independent. Overlapping flushes for the same owner, even inside send or commit, return the identical pending promise. After settlement a flush starts fresh, including after an empty drain.
Worker: send an unsent head, mark it sent on success, then commit. Remove it only on successful commit. On a synchronous throw or rejection stop and reject with the original reason. The next flush retries only the failed stage. No automatic retry.
revoke drops the entire old queue immediately. A new owner of that key can start even while old I/O is pending. The old worker must check live before each operation and after each await. Once stale, stop successfully even if the outstanding call failed; never update state or start another operation. Old cleanup must not release the new owner's lock.`,
    starter: `import type {Contract,Job} from './contract.ts';
import {drain} from './worker.ts';
export const service:Contract=io=>{
  const queues=new Map<string,Job[]>();
  const active=new Map<string,Promise<void>>();
  function queue(k:string){if(!queues.has(k))queues.set(k,[]);return queues.get(k)!}
  return {
    put(k,id){queue(k).push({id,sent:false})},
    revoke(k){queues.delete(k);active.delete(k)},
    flush(k){
      if(!active.has(k)) active.set(k,drain(k,queue(k),io,()=>queues.has(k)).finally(()=>active.delete(k)));
      return active.get(k)!;
    }
  };
};`,
    helpers: {
      "worker.ts": `import type {Work} from './contract.ts';
export const drain:Work=async(k,q,io,live)=>{
  while(q.length && live()){
    const job=q[0];
    await io.send(k,job.id);
    await io.commit(k,job.id);
    q.shift();
  }
};`,
    },
    example: `const log=[];let offline=true;const b=run({send:async()=>log.push('send'),commit:async()=>{log.push('commit');if(offline)throw Error()}});
b.put('a','1');await b.flush('a').catch(()=>{});offline=false;await b.flush('a');return log;`,
    expected: ["send", "commit", "commit"],
    checks: [
      {
        name: "persisted head and interrupted delivery",
        driver: `const {recover}=await import('./client.ts');const log=[],err={};let live=true;
const q=[{id:'1',sent:true},{id:'2',sent:false}];
const io={send(k,id){log.push('s'+id);throw err},async commit(k,id){log.push('c'+id)}};
const ok=await recover('k',q,io,()=>live).catch(e=>e===err);
io.send=async()=>{live=false;throw err};await recover('k',q,io,()=>live);return [ok,log,q]`,
        expected: [true, ["c1", "s2"], [{ id: "2", sent: false }]],
      },
      {
        name: "replacement owner survives late completion",
        driver: `const log=[],start={},release={};const gates=['old','new'].map(id=>new Promise(r=>{start[id]=r}));
const b=run({async send(k,id){log.push('s'+id);start[id]();await new Promise(r=>release[id]=r)},async commit(k,id){log.push('c'+id)}});
b.put('p','old');const old=b.flush('p');await gates[0];b.revoke('p');b.put('p','new');const fresh=b.flush('p');await gates[1];
release.old();await old;const again=b.flush('p');release.new();await fresh;return [fresh===again,log]`,
        expected: [true, ["sold", "snew", "cnew"]],
      },
      {
        name: "reentry, duplicates and independent progress",
        driver: `const log=[];let nested;const b=run({async send(k,id){log.push(k+id);if(log.length===1){b.put(k,id);nested=b.flush(k);b.put('y','2');await b.flush('y')}},async commit(k,id){log.push('c'+k)}});
b.put('x','1');const p=b.flush('x');await p;return [nested===p,log]`,
        expected: [true, ["x1", "y2", "cy", "cx", "x1", "cx"]],
      },
    ],
  },
  {
    id: "seat-holds",
    category: "Transactions",
    prompt:
      "The venue's hold log looks valid but the availability view shows overlapping reservations after exchanges. Repair replay for both generations of terminals.",
    contract: `export type Span=readonly [number,number];
export type Request={at:number;id:string;until:number;ranges:readonly Span[];legacy?:boolean};
export type Contract=(events:readonly Request[],now:number)=>{accepted:boolean[];holds:[string,number,number][]};`,
    client: `import type {Span} from './contract.ts';
import {normalize} from './ranges.ts';
// Used to preview the seats on the checkout page.
export const preview:(ranges:readonly Span[],legacy:boolean)=>Span[]=normalize;`,
    guide: `Replay nondecreasing timestamps through now (ignore future events). Expire every hold with until <= current time before processing each event and at now. A request replaces the named hold atomically. Empty ranges cancel it successfully. All other requests need until > at and valid ranges. Conflicts with other owners reject the whole request, preserving the original hold and expiry. No conflicts with oneself. Renewals replace, not extend, the expiry.
Current ranges are half-open [start,end); older terminals use inclusive endpoints. Inputs are integer seats from 0 to 10^12. Reject reversed, negative or empty half-open ranges. The preview must throw RangeError on invalid input; replay records false instead. Normalize into sorted disjoint half-open spans, coalescing overlap and adjacency for the same hold. Do not enumerate seats or mutate input. Return one boolean per processed request, then live [id,start,end] spans in ascending start order.`,
    starter: `import type {Contract,Span} from './contract.ts';
import {normalize} from './ranges.ts';
export const service:Contract=(events,now)=>{
  const holds=new Map<string,{ranges:Span[];until:number}>();const accepted:boolean[]=[];
  for(const e of events){
    holds.delete(e.id);
    const ranges=normalize(e.ranges,!!e.legacy);
    const conflict=[...holds.values()].some(h=>h.ranges.some(([l,r])=>ranges.some(([a,b])=>a<r && b>l)));
    accepted.push(!conflict);
    if(!conflict)holds.set(e.id,{ranges,until:e.until});
  }
  const rows:[string,number,number][]=[];
  for(const [id,h] of holds)if(h.until>now)for(const [a,b] of h.ranges)rows.push([id,a,b]);
  return {accepted,holds:rows};
};`,
    helpers: {
      "ranges.ts": `import type {Span} from './contract.ts';
export function normalize(input:readonly Span[],legacy:boolean):Span[]{
  return input.map(([a,b])=>[a,b]);
}`,
    },
    example: `return run([{at:0,id:'a',until:5,legacy:true,ranges:[[1,3]]},{at:1,id:'b',until:8,ranges:[[3,6]]}],2)`,
    expected: { accepted: [true, false], holds: [["a", 1, 4]] },
    checks: [
      {
        name: "legacy singles, empty spans and large sparse ranges",
        driver: `const {preview}=await import('./client.ts');
const data=Object.freeze([[9,10**12],[0,0],[1,3],[2,8]].map(Object.freeze));
return [preview(data,true),...[[-1,3],[3,3],[5,2]].map(s=>{try{preview([s],false);return false}catch(e){return e instanceof RangeError}})]`,
        expected: [[[0, 1000000000001]], true, true, true],
      },
      {
        name: "atomic rejected replacements and renewal at the deadline",
        driver: `const h=(at,id,until,...ranges)=>({at,id,until,ranges});
return run([h(0,'a',3,[6,8]),h(0,'b',9,[1,4]),h(1,'a',10,[0,1],[3,5]),h(2,'c',5,[6,7]),h(2,'b',3,[2,4]),h(3,'d',8,[2,8]),h(4,'d',9,[5,5]),h(9,'z',12,[0,1])],4)`,
        expected: {
          accepted: [true, true, false, false, true, true, false],
          holds: [["d", 2, 8]],
        },
      },
      {
        name: "replacement order, adjacent owners and cancellation",
        driver: `const h=(id,until,...ranges)=>({at:1,id,until,ranges});
return run([h('z',9,[10,15]),h('b',8,[2,4]),h('a',6,[0,2],[4,10]),h('b',0),h('z',7,[8,16]),h('c',1,[2,3]),h('d',10,[2,4])],6)`,
        expected: {
          accepted: [true, true, true, true, false, false, true],
          holds: [
            ["d", 2, 4],
            ["z", 10, 15],
          ],
        },
      },
    ],
  },
  {
    id: "shard-resume",
    category: "Pagination",
    prompt:
      "The merged activity feed skips entries between pages. A few archived events appear again after resuming. Fix the reader without increasing upstream reads.",
    contract: `export type Row={time:number;id:string;rev:number;gone?:boolean;label:string};
export type Read=(shard:number,token:string|null)=>Promise<{row:Row;next:string}|null>;
export type Contract=(read:Read,cursors:readonly (string|null)[],limit:number)=>Promise<{items:Row[];cursors:(string|null)[]}>;`,
    client: `import type {Row,Read} from './contract.ts';
import {compare} from './order.ts';
export const order:(a:Row,b:Row)=>number=compare;
// Tokens belong to one shard. No offset arithmetic in application code.
export function source(pages:Row[][],log:string[]):Read {
  return async(i,key)=>{
    const n=key===null?0:pages[i].findIndex((_,j)=>key===i+'@'+j)+1;
    if(key!==null && !n)throw Error('unknown token');
    log.push(i+':'+n);
    return pages[i][n]?{row:Object.freeze(pages[i][n]),next:i+'@'+n}:null;
  };
}`,
    guide: `Each shard is strictly sorted by descending numeric time, then ascending JS string id. compare must return a negative/zero/positive number for earlier/equal/later; equality ignores payload and revision. Shards can overlap. Consume all heads with the same (time,id) together; highest revision wins. On ties a gone row wins, then lowest shard index. Suppress gone winners without counting them toward the limit.
Read returns one row and an opaque continuation, or null at EOF. Null input starts a shard. Output each shard's token after the last consumed row, not the last fetched row. Do not change caller data. Keep at most one lookahead per shard: read each (shard,token) at most once per call and refill only consumed heads. No reads after reaching the visible limit. A zero limit does no I/O. Propagate failures unchanged; do not retain partial progress across calls.`,
    starter: `import type {Contract,Row} from './contract.ts';
import {compare} from './order.ts';
export const service:Contract=async(read,start,limit)=>{
  const cursors=[...start],items:Row[]=[];
  async function load(i:number){const page=await read(i,cursors[i]);if(page)cursors[i]=page.next;return page}
  const heads=await Promise.all(cursors.map((_,i)=>load(i)));
  while(items.length<limit){
    const first=heads.flatMap((h,i)=>h?[{i,...h}]:[]).sort((a,b)=>compare(a.row,b.row))[0];
    if(!first)break;
    if(!first.row.gone)items.push(first.row);
    heads[first.i]=await load(first.i);
  }
  return {items,cursors};
};`,
    helpers: {
      "order.ts": `import type {Row} from './contract.ts';
export function compare(a:Row,b:Row){return b.time-a.time || b.id.localeCompare(a.id)}`,
    },
    example: `const {source}=await import('./client.ts');const r=id=>({time:1,id,rev:1,label:id});
return (await run(source([[r('b')],[r('a')]],[]),[null,null],2)).items.map(x=>x.id)`,
    expected: ["a", "b"],
    checks: [
      {
        name: "cursor checkpoints and exact lookahead",
        driver: `const {source}=await import('./client.ts');const r=time=>({time,id:'x',rev:0,label:''});const log=[];
const read=source([[r(9),r(7)],[r(8),r(6)]],log);const p=await run(read,Object.freeze([null,null]),1);const first=log.splice(0).sort();
const q=await run(read,Object.freeze(p.cursors),2);return [p.cursors,first,q.items.map(x=>x.time),q.cursors,log.sort()]`,
        expected: [
          ["0@0", null],
          ["0:0", "1:0"],
          [8, 7],
          ["0@1", "1@0"],
          ["0:1", "1:0", "1:1"],
        ],
      },
      {
        name: "cross-shard suppression and tied revisions",
        driver: `const {source}=await import('./client.ts');const r=(id,rev,label,gone=false)=>({id,time:0,rev,label,gone});
const read=source([[r('a',3,'a'),r('b',1,'b'),r('c',5,'first')],[r('a',3,'del',true),r('b',2,'new'),r('c',5,'second')],[r('b',1,'gone',true)]],[]);
const p=await run(read,[null,null,null],2);return [p.items.map(x=>x.label),p.cursors]`,
        expected: [
          ["new", "first"],
          ["0@2", "1@2", "2@0"],
        ],
      },
      {
        name: "binary ordering, empty pages and failed reads",
        driver: `const {order}=await import('./client.ts');const e={},log=[];const read=async()=>{log.push(1);throw e};const cursor=Object.freeze(['']);
const r=(id,time=9)=>({id,time,rev:1,label:''});
const zero=await run(read,cursor,0);const caught=await run(read,cursor,1).catch(x=>x===e);
return [zero,caught,log,Math.sign(order(r('Z'),r('a'))),Math.sign(order(r('x',10),r('x'))),order(r('a'),{...r('a'),rev:7})===0]`,
        expected: [{ items: [], cursors: [""] }, true, [1], -1, -1, true],
      },
    ],
  },
  {
    id: "formula-rebuild",
    category: "Incremental computation",
    prompt:
      "Totals stay stale after a sheet import. Support's full rebuild workaround causes duplicate notifications and fails on partially loaded sheets. Repair incremental updates, not the UI.",
    contract: `export type Cell=number|readonly string[];
export type Edges=ReadonlyMap<string,readonly string[]>;
export type Contract=(computed:(id:string)=>void)=>{
  apply:(batch:readonly (readonly [string,Cell|null])[])=>void;
  read:(id:string)=>number|null;
};`,
    client: `import type {Edges} from './contract.ts';
import {dirty} from './invalidate.ts';
// The preview needs the same invalidation set before the sheet is modified.
export const preview:(before:Edges,after:Edges,edited:readonly string[])=>string[]=dirty;`,
    guide: `Each batch commits together. Last edit wins per cell, null removes a cell. An array is a formula: sum the current referenced values (including repeated references, empty sum 0). Missing inputs, cycles, and everything depending on either read as null. Recovery must work without a reset. Keep a detached copy of inputs.
Graphs map a formula to its sources. dirty returns the unique edited IDs and all transitive dependents following the UNION of old and new edges, in default JS sort order. Edited includes repeated or same-value assignments. Notify computed exactly once per dirty formula with a numeric result during apply, never for literals, invalid formulas, unrelated cells or reads. No notification order is required. Cached values outside the dirty set must remain available. Each sheet is independent.`,
    starter: `import type {Contract,Cell} from './contract.ts';
import {dirty} from './invalidate.ts';
export const service:Contract=computed=>{
  const cells=new Map<string,Cell>(),values=new Map<string,number>();
  function edges(){return new Map([...cells].flatMap(([k,v])=>typeof v==='number'?[]:[[k,v] as const]))}
  return {read:id=>values.get(id)??null,apply(batch){
    const before=edges();
    for(const [k,v] of batch)if(v===null)cells.delete(k);else cells.set(k,v);
    for(const id of dirty(before,edges(),batch.map(([k])=>k))){
      const c=cells.get(id);
      if(c===undefined)values.delete(id);
      else if(typeof c==='number')values.set(id,c);
      else {values.set(id,c.reduce((s,k)=>s+(values.get(k)??0),0));computed(id)}
    }
  }};
};`,
    helpers: {
      "invalidate.ts": `import type {Edges} from './contract.ts';
export function dirty(before:Edges,after:Edges,ids:readonly string[]){
  const found=new Set(ids);
  for(const [id,refs] of after) if(refs.some(k=>ids.includes(k)))found.add(id);
  return [...found].sort();
}`,
    },
    example: `const sheet=run(()=>{});sheet.apply([['a',1],['b',['a']],['c',['b','b']]]);sheet.apply([['a',3]]);return sheet.read('c')`,
    expected: 6,
    checks: [
      {
        name: "alternating old and new reverse edges",
        driver: `const {preview}=await import('./client.ts');
return preview(new Map([['b',['a']],['d',['c']],['a',['d']]]),new Map([['c',['b']],['q',['q']]]),Object.freeze(['a','a','gone']))`,
        expected: ["a", "b", "c", "d", "gone"],
      },
      {
        name: "cycles, missing inputs and repair without restart",
        driver: `const log=[];const s=run(k=>log.push(k));const inspect=()=>[s.read('a'),s.read('b'),s.read('z'),log.splice(0).sort()];
s.apply([['a',['b']],['b',['a']],['z',['a','b']]]);const loop=inspect();
s.apply([['b',4]]);const ok=inspect();s.apply([['b',null]]);const missing=inspect();
s.apply([['b',9],['b',0]]);return [loop,ok,missing,inspect()]`,
        expected: [
          [null, null, null, []],
          [4, 4, 8, ["a", "z"]],
          [null, null, null, []],
          [0, 0, 0, ["a", "z"]],
        ],
      },
      {
        name: "rewiring, diamond fanout and notification budget",
        driver: `const log=[],s=run(k=>log.push(k)),refs=['x','y','x'];
s.apply([['sum',refs],['y',['z']],['x',['z']],['z',2],['unrelated',[]]]);refs.length=0;
const first=s.read('sum');log.length=0;s.apply([['z',8],['z',3],['x',10]]);
const next=[s.read('sum'),log.splice(0).sort()];s.apply([['z',3]]);
return [first,next,s.read('sum'),s.read('unrelated'),log.sort(),run(()=>{}).read('x')]`,
        expected: [6, [23, ["sum", "y"]], 23, 0, ["sum", "y"], null],
      },
    ],
  },
  {
    id: "frame-stream",
    category: "Streaming compatibility",
    prompt:
      "An importer occasionally reports a bad delimiter after an emoji. Reconnecting fixes it, but empty legacy fields then disappear. Repair the mixed streaming decoder and length accounting.",
    contract: `export type Event={value:string}|{error:'invalid'|'incomplete'};
export type Contract=()=>{push:(chunk:string,final?:boolean)=>Event[]};`,
    client: `import {width} from './length.ts';
// Egress uses the same byte count as ingress.
export function pack(s:string){return '#'+width(s)+':'+s+'|'};`,
    guide: `Input chunks are JS strings and may split anywhere, including inside a surrogate pair. Decode consecutive records immediately, retaining only unfinished data between pushes. Legacy records end at an unescaped |; a backslash quotes exactly the next character (including #, | or backslash). Empty records count. A # at the start of a record instead starts #N:payload|. N is decimal UTF-8 bytes (0 through 999999, no redundant leading zeros). Payload is literal, including delimiters and backslashes. width counts UTF-8 bytes of a complete string, throwing RangeError on unpaired surrogates. No platform encoders are supplied.
On a malformed prefix, unpaired surrogate followed by a nonmatching character, byte boundary through a scalar, or wrong terminator, emit one invalid error after any completed records. Discard the rest of that stream through final=true. A potentially valid trailing fragment at final emits one incomplete error (including a trailing high surrogate or backslash). Final always resets; no phantom record at EOF. Instances must not share buffers.`,
    starter: `import type {Contract,Event} from './contract.ts';
import {width} from './length.ts';
export const service:Contract=()=>{
  let pending='';
  return {push(chunk,final=false){
    pending+=chunk;const out:Event[]=[];
    while(pending.includes('|')){
      const end=pending.indexOf('|'),line=pending.slice(0,end);pending=pending.slice(end+1);
      const header=/^#([0-9]+):/.exec(line);
      if(header){const value=line.slice(header[0].length);out.push(width(value)===Number(header[1])?{value}:{error:'invalid'})}
      else if(line)out.push({value:line});
    }
    if(final)pending='';return out;
  }};
};`,
    helpers: {
      "length.ts": `export function width(text:string){return text.length}`,
    },
    example: `return run().push('#4:🌐|ok|',true)`,
    expected: [{ value: "🌐" }, { value: "ok" }],
    checks: [
      {
        name: "encoder byte boundaries and ill-formed text",
        driver: `const {pack}=await import('./client.ts');return [pack('Aé水🌐'),pack(''),...['\\ud800','a\\udc00','\\ud800x'].map(s=>{try{pack(s);return false}catch(e){return e instanceof RangeError}})]`,
        expected: ["#10:Aé水🌐|", "#0:|", true, true, true],
      },
      {
        name: "split escapes, embedded separators and interleaving",
        driver: `const a=run(),b=run(),slash=String.fromCharCode(92);return [a.push('|a'+slash),b.push('#0:|'),a.push('|b|#5:|\\ud83c'),a.push('\\udf10|'+slash+'#1:x|'),b.push(slash+slash+'|',true),a.push('',true)]`,
        expected: [
          [{ value: "" }],
          [{ value: "" }],
          [{ value: "a|b" }],
          [{ value: "|🌐" }, { value: "#1:x" }],
          [{ value: "\\" }],
          [],
        ],
      },
      {
        name: "poisoned streams, truncation and final reset",
        driver: `const d=run();return [d.push('ok|#1:é|bad|'),d.push('ignored|',true),...['#01:a|','#2:é!','#1000000:', '#2:a','a\\ud800','done|'].map(x=>d.push(x,true))]`,
        expected: [
          [{ value: "ok" }, { error: "invalid" }],
          [],
          [{ error: "invalid" }],
          [{ error: "invalid" }],
          [{ error: "invalid" }],
          [{ error: "incomplete" }],
          [{ error: "incomplete" }],
          [{ value: "done" }],
        ],
      },
    ],
  },
  {
    id: "lease-pool",
    category: "Resource lifecycle",
    prompt:
      "The preview service leaks readers after a cancelled open. A late completion can also close a reader still leased by another tab. Repair lifecycle management without changing the public API.",
    contract: `export type Resource={label:string};
export type Lease={value:Resource; release:()=>void};
export type Contract=(open:(key:string)=>Promise<Resource>,close:(value:Resource)=>void)=>{
  acquire:(key:string)=>{ready:Promise<Lease>;cancel:()=>void};
};`,
    client: `import {lease} from './handle.ts';
import type {Resource,Lease} from './contract.ts';
// The non-pooled thumbnail view still constructs handles directly.
export const handle:(r:Resource,onRelease:()=>void)=>Lease=lease;`,
    guide: `Call open immediately on first acquire. Coalesce pending and fulfilled acquisitions by key within a pool. Each request gets its own promise and distinct handle, sharing the resource identity. Pending cancellation is immediate, idempotent, and rejects ready with Error('cancelled'). An open result is pending until handled asynchronously. After settlement cancel does nothing. Opening may throw synchronously or reject: reject remaining waiters with the original reason and allow a fresh attempt.
Abandon an opening as soon as its last waiter cancels. A new acquisition must not wait for or reuse it. Close any late successful orphan exactly once; ignore abandoned failures. The last released lease evicts and synchronously closes its resource. Evict before invoking close, which can reenter acquire. Handle release is synchronous and at most once, even on reentry. Different pools and keys are independent.`,
    starter: `import type {Contract,Resource} from './contract.ts';
import {lease} from './handle.ts';
export const service:Contract=(open,close)=>{
  const cache=new Map<string,Promise<Resource>>();
  return {acquire(key){
    if(!cache.has(key))cache.set(key,open(key));
    const ready=cache.get(key)!.then(r=>lease(r,()=>{cache.delete(key);close(r)}));
    return {ready,cancel(){cache.delete(key)}};
  }};
};`,
    helpers: {
      "handle.ts": `import type {Resource,Lease} from './contract.ts';
export function lease(value:Resource,onRelease:()=>void):Lease{return {value,release:onRelease}}`,
    },
    example: `const closed=[];const p=run(async label=>({label}),r=>closed.push(r.label));const h=await p.acquire('a').ready;h.release();h.release();return closed`,
    expected: ["a"],
    checks: [
      {
        name: "individual cancellation and shared ownership",
        driver: `let calls=0;const closed=[];const p=run(async label=>({label,n:++calls}),r=>closed.push(r.n));
const a=p.acquire('k'),b=p.acquire('k'),c=p.acquire('k');const reason=a.ready.catch(e=>e.message);a.cancel();a.cancel();const x=await b.ready,y=await c.ready;
b.cancel();x.release();x.release();const before=closed.slice();const z=await p.acquire('k').ready;y.release();z.release();const fresh=await p.acquire('k').ready;fresh.release();
return [await reason,x!==y,x.value===y.value,y.value===z.value,before,calls,closed]`,
        expected: ["cancelled", true, true, true, [], 2, [1, 2]],
      },
      {
        name: "orphan resolution cannot evict a successor",
        driver: `const resolvers=[],log=[];const p=run(()=>new Promise(r=>resolvers.push(r)),r=>log.push(r.label));
const a=p.acquire('k');const cancelled=a.ready.catch(e=>e.message);a.cancel();const reason=await cancelled;
const b=p.acquire('k');resolvers[1]({label:'new'});const h=await b.ready;resolvers[0]({label:'old'});await new Promise(setImmediate);
const other=await p.acquire('k').ready;h.release();other.release();return [reason,h.value===other.value,resolvers.length,log]`,
        expected: ["cancelled", true, 2, ["old", "new"]],
      },
      {
        name: "retry and reentrant disposal",
        driver: `const {handle}=await import('./client.ts');let n=0;const h=handle({},()=>{if(++n===1)h.release()});h.release();
const e={},closed=[];let calls=0,next;const p=run(()=>{calls++;if(calls===1)throw e;if(calls===2)return Promise.reject(e);return Promise.resolve({label:String(calls)})},v=>{closed.push(v.label);if(!next)next=p.acquire('x')});
const first=await p.acquire('x').ready.catch(x=>x===e);const second=await p.acquire('x').ready.catch(x=>x===e);(await p.acquire('x').ready).release();(await next.ready).release();return [n,first,second,closed]`,
        expected: [1, true, true, ["3", "4"]],
      },
    ],
  },
  {
    id: "release-train",
    category: "Deployment planning",
    prompt:
      "The rollout planner sometimes selects a cheap but disruptive deployment. On a second cluster it reports no plan even though a sequence of reversible changes worked by hand. Fix the planner and dry-run preview.",
    contract: `export type Move={id:string;need:readonly string[];block:readonly string[];add:readonly string[];drop:readonly string[];risk:number;cost:number};
export type Contract=(start:readonly string[],goal:readonly string[],moves:readonly Move[])=>string[]|null;`,
    client: `import type {Move} from './contract.ts';
import {apply} from './transition.ts';
// Used independently in a dry run. Flags are opaque, not comma-separated.
export const preview:(state:readonly string[],move:Move)=>string[]|null=apply;`,
    guide: `States are sets of arbitrary string flags. Require every need and no block in the PRE-state. Inapplicable moves return null. Otherwise drop, then add (add wins), and return a fresh sorted unique array. Never mutate. Flags can be removed and reintroduced. The finite catalog has unique IDs, nonnegative integer risk and cost, and may contain no-ops or zero-cost cycles. A move may be used repeatedly.
Goal means exact set equality, not a subset. Return null if unreachable. Rank complete plans by lowest peak risk, then total cost, then fewest moves, then lexicographically smallest sequence of IDs using JS string order element by element. Peak is the maximum single risk, not the sum. Return IDs only. Search must terminate without a fixed depth limit.`,
    starter: `import type {Contract} from './contract.ts';
import {apply} from './transition.ts';
export const service:Contract=(start,goal,moves)=>{
  const queue=[{state:[...start],path:[] as string[],cost:0}];const seen=new Set<string>();
  while(queue.length){
    queue.sort((a,b)=>a.cost-b.cost);
    const {state,path,cost}=queue.shift()!;
    if(goal.every(x=>state.includes(x)))return path;
    if(seen.has(state.join()))continue;seen.add(state.join());
    for(const m of moves){const next=apply(state,m);if(next)queue.push({state:next,path:[...path,m.id],cost:cost+m.cost})}
  }
  return null;
};`,
    helpers: {
      "transition.ts": `import type {Move} from './contract.ts';
export function apply(state:readonly string[],m:Move){
  if(!m.need.every(x=>state.includes(x)))return null;
  return [...state,...m.add].filter(x=>!m.drop.includes(x)).sort();
}`,
    },
    example: `const m=(id,block,cost)=>({id,block,cost,risk:1,need:['old'],drop:['old'],add:['new']});
return run(['old'],['new'],[m('unsafe',['old'],1),m('safe',[],3)])`,
    expected: ["safe"],
    checks: [
      {
        name: "peak threshold changes the cheapest prefix",
        driver: `const m=(id,a,b,risk,cost)=>({id,need:[a],block:[],drop:[a],add:[b],risk,cost});
const moves=[m('quiet','s','b',1,50),m('cheap','s','b',3,1),m('finish','b','t',4,2),m('direct','s','t',5,0)];
return [run(['s'],['b'],moves),run(['s'],['t'],moves)]`,
        expected: [["quiet"], ["cheap", "finish"]],
      },
      {
        name: "collision-free state, exact goal and repeatable moves",
        driver: `const m=(id,need,drop,add)=>({id,need,block:[],drop,add,risk:0,cost:0});
const moves=[m('split',['a,b'],['a,b'],['a','b']),m('arm',['a'],[],['ready']),m('switch',['ready','b'],['ready','b'],['c'])];
return [run(['a,b'],['ready','c','a'],moves),run(['a,b'],['a'],moves),run(['a','a'],['a'],moves)]`,
        expected: [["split", "arm", "switch", "arm"], null, []],
      },
      {
        name: "atomic preview and route ties",
        driver: `const {preview}=await import('./client.ts');const m=(id,a,b,cost)=>({id,need:[a],block:[],drop:[a],add:[b],risk:1,cost});
const moves=[m('a,','s','x',0),m('b','x','t',2),m('a','s','y',1),m('z','y','t',1)];
const state=Object.freeze(['s','s','u']);return [preview(state,{...m('go','s','s',0),add:['s','u']}),preview(state,{...m('go','s','t',0),block:['s']}),run(['s'],['t'],moves),run(['s'],['t'],[...moves,m('z2','s','t',2)])]`,
        expected: [["s", "u"], null, ["a", "z"], ["z2"]],
      },
    ],
  },
];
