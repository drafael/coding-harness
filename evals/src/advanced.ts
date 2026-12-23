import type { Task } from "./cases.js";

// A check runs in a fresh process. Only its driver goes to the executor, never its oracle.
type Check = { name: string; driver: string; expected: unknown };
type Pilot = Task & { checks: Check[] };
export function repair(spec: {
  id: string;
  category: string;
  difficulty: "Hard" | "Expert";
  prompt: string;
  contract: string;
  starter: string;
  checks: Check[];
  helpers?: Record<string, string>;
}): Pilot {
  const {
    id,
    category,
    difficulty,
    prompt,
    contract,
    starter,
    checks,
    helpers,
  } = spec;
  return {
    id,
    category,
    difficulty,
    prompt,
    checks,
    allowed: ["service.ts", ...Object.keys(helpers ?? {})],
    files: {
      "package.json": '{"type":"module"}',
      "contract.ts": contract,
      "service.ts": starter,
      ...helpers,
      "consumer.ts": `import type { Contract } from './contract.ts';
import { service } from './service.ts';
export const run: Contract = service;`,
    },
    rubric:
      "Preserve the consumer API and satisfy all cases: " +
      checks.map((c) => c.name).join(", "),
  };
}

const advancedRepairs: Pilot[] = [
  repair({
    id: "profile-chain",
    category: "Multi-file repair",
    difficulty: "Hard",
    prompt: `Fix the configuration loader and merge helper. Resolve the selected profile's parent chain from oldest to newest, then apply the override. For each option separately, undefined inherits and null resets to the factory value. Ignore parent metadata. Missing profiles and cycles on the active path throw RangeError with message missing:<name> or cycle:<first repeated name>. Use only own profile names. Never mutate inputs or retain settings across calls.`,
    contract: `export type Settings={limit:number; enabled:boolean; tag:string};
export type Layer={ [K in keyof Settings]?:Settings[K]|null };
export type Profile=Layer & {parent?:string};
export type Contract=(profiles:Readonly<Record<string,Profile>>, selected:string, override:Layer)=>Settings;
export const factory=Object.freeze({limit:10,enabled:true,tag:'base'});`,
    helpers: {
      "merge.ts": `import type {Settings,Layer} from './contract.ts';
export function merge(a:Settings,b:Layer):Settings {
 return {limit:b.limit||a.limit,enabled:b.enabled||a.enabled,tag:b.tag||a.tag};
}`,
    },
    starter: `import {factory,type Contract} from './contract.ts';
import {merge} from './merge.ts';
export const service:Contract=(profiles,name,override)=>merge(merge(factory,profiles[name]!),override);`,
    checks: [
      {
        name: "leaf precedence and falsy values",
        driver: `return run({a:{limit:20,tag:'x'}},'a',{limit:0,tag:'',enabled:false})`,
        expected: { limit: 0, enabled: false, tag: "" },
      },
      {
        name: "inherit and reset independently",
        driver: `const p=Object.freeze({root:Object.freeze({enabled:false,limit:99,tag:'prod'}),mid:{parent:'root',limit:null},end:{parent:'mid',tag:undefined}});return [run(p,'end',Object.freeze({enabled:null})),run(p,'root',{})]`,
        expected: [
          { limit: 10, enabled: true, tag: "prod" },
          { limit: 99, enabled: false, tag: "prod" },
        ],
      },
      {
        name: "missing ancestors and inherited keys",
        driver: `return ['p','toString','constructor'].map(k=>{try{return run({p:{parent:'absent'}},k,{})}catch(e){return e instanceof RangeError&&e.message}})`,
        expected: ["missing:absent", "missing:toString", "missing:constructor"],
      },
      {
        name: "reachable cycle only",
        driver: `const p={good:{},a:{parent:'b'},b:{parent:'c'},c:{parent:'b'}};const ok=run(p,'good',{});try{run(p,'a',{})}catch(e){return [ok,e instanceof RangeError&&e.message]}`,
        expected: [{ limit: 10, enabled: true, tag: "base" }, "cycle:b"],
      },
    ],
  }),
  repair({
    id: "flight-cache",
    category: "Async coordination",
    difficulty: "Expert",
    prompt: `Repair the in-flight request cache. get must call load synchronously once per outstanding key and return the identical Promise to all joiners. Normalize synchronous throws to rejected Promises. Forget both successes and failures before a caller awaiting the result resumes. drop detaches immediately without cancelling callers. An older completion must not evict a replacement. Keep instances independent.`,
    contract: `export type Contract=(load:(key:string)=>Promise<number>)=>{get(key:string):Promise<number>;drop(key:string):void};`,
    starter: `import type {Contract} from './contract.ts';
export const service:Contract=load=>{
 const pending=new Map<string,Promise<number>>();
 return {get(key){const p=pending.get(key)??load(key).then(v=>{pending.delete(key);return v});pending.set(key,p);return p},drop(key){pending.delete(key)}};
};`,
    checks: [
      {
        name: "join and reload after success",
        driver: `let calls=0;const c=run(async()=>++calls);const a=c.get('k'),b=c.get('k');return [calls,a===b,await a,await c.get('k')]`,
        expected: [1, true, 1, 2],
      },
      {
        name: "synchronous and async failures allow retries",
        driver: `let calls=0;const c=run(()=>{if(++calls===1)throw Error('sync');if(calls===2)return Promise.reject(Error('async'));return Promise.resolve(7)});return [await c.get('k').catch(e=>e.message),await c.get('k').catch(e=>e.message),await c.get('k')]`,
        expected: ["sync", "async", 7],
      },
      {
        name: "stale fulfillment cannot evict replacement",
        driver: `const d=[];const c=run(()=>new Promise(r=>d.push(r)));const a=c.get('x');c.drop('x');const b=c.get('x');d[0](3);const v=await a;const same=c.get('x')===b;d[1](7);return [v,same,await b,d.length]`,
        expected: [3, true, 7, 2],
      },
      {
        name: "stale rejection and key isolation",
        driver: `let n=0;const d=Promise.withResolvers(),next=Promise.withResolvers();const load=()=>[d.promise,next.promise][n++]??Promise.resolve(n);const c=run(load),other=run(load);const first=c.get('p');c.drop('p');const p=c.get('p');d.reject('lost');const error=await first.catch(e=>e);const joined=c.get('p')===p;const a=other.get('p'),b=c.get('q');next.resolve(2);return [error,joined,await p,await a,await b]`,
        expected: ["lost", true, 2, 3, 4],
      },
    ],
  }),
  repair({
    id: "atomic-ledger",
    category: "Data consistency",
    difficulty: "Expert",
    prompt: `Implement atomic transfer batches. Accounts exist in the initial nonnegative balances; all arithmetic stays within safe integers. Each transfer must have a positive integer amount and distinct known endpoints. Apply in order; an overdraft, invalid transfer or reused ID with different fields rejects the whole batch (false). An identical replay within or across successful batches has no effect. Failed batches reserve no IDs. Return detached snapshots and never mutate caller data.`,
    contract: `export type Move=readonly [id:string,from:string,to:string,amount:number];
export type Contract=(initial:Readonly<Record<string,number>>)=>{post(batch:readonly Move[]):boolean;snapshot():Record<string,number>};`,
    starter: `import type {Contract} from './contract.ts';
export const service:Contract=initial=>{const b={...initial};return {post(batch){for(const [,from,to,n] of batch){if(b[from]!<n)return false;b[from]!-=n;b[to]!+=n}return true},snapshot:()=>b}};`,
    checks: [
      {
        name: "ordered funding and identical replay",
        driver: `const l=run({a:8,b:0,c:0}),t=['a','a','b',6];return [l.post([t,t,['b','b','c',5]]),l.post([t]),l.snapshot()]`,
        expected: [true, true, { a: 2, b: 1, c: 5 }],
      },
      {
        name: "overdraft rolls back balances and IDs",
        driver: `const l=run({a:4,b:0}),a=['1','a','b',3];return [l.post([a,['2','a','b',2]]),l.snapshot(),l.post([a]),l.snapshot()]`,
        expected: [false, { a: 4, b: 0 }, true, { a: 1, b: 3 }],
      },
      {
        name: "conflicts do not clobber history",
        driver: `const l=run({a:10,b:0}),t=['x','a','b',2];return [l.post([t]),l.post([['y','b','a',1],['x','a','b',1]]),l.post([t]),l.post([['z','a','b',1],['z','b','a',1]]),l.snapshot()]`,
        expected: [true, false, true, false, { a: 8, b: 2 }],
      },
      {
        name: "validation and detached state",
        driver: `const l=run(Object.freeze({a:5,b:0}));const s=l.snapshot();s.a=1;return [l.post([]),...[['a','a',1],['a','b',0],['b','a',-1],['a','b',1.5],['a','constructor',1]].map(t=>l.post([['x',...t]])),l.snapshot()]`,
        expected: [true, false, false, false, false, false, { a: 5, b: 0 }],
      },
    ],
  }),
  repair({
    id: "wire-compat",
    category: "Compatibility",
    difficulty: "Hard",
    prompt: `Replace the legacy record parser without changing the consumer API. Each input chunk is an arbitrary fragment of one stream. Unescaped | ends a field and unescaped LF ends a record. A backslash quotes exactly the next character, including LF or backslash, across chunks. Preserve empty fields and blank records. At EOF finish an unterminated record if any input has followed the last record boundary; a dangling backslash is literal. Empty stream means no records. Do not concatenate all chunks: support a single traversal of an iterable.`,
    contract: `export type Contract=(chunks:Iterable<string>)=>string[][];`,
    starter: `import type {Contract} from './contract.ts';
export const service:Contract=chunks=>Array.from(chunks).flatMap(s=>s.split('\\n').map(line=>line.split('|')));`,
    checks: [
      {
        name: "no phantom final record",
        driver: `return [run([]),run(['','']),run(['a|b\\n','\\n','c|'])]`,
        expected: [[], [], [["a", "b"], [""], ["c", ""]]],
      },
      {
        name: "quoting crosses chunks",
        driver: `return run(['a\\\\','','|b|c\\\\','\\nd\\n'])`,
        expected: [["a|b", "c\nd"]],
      },
      {
        name: "literal slashes and trailing escape",
        driver: `const s=String.fromCharCode(92);return run([s,s,'|',s+'q',s])`,
        expected: [["\\", "q\\"]],
      },
      {
        name: "every split and one-shot iterator",
        driver: `const s='|a\\\\|b\\n||';return Array.from({length:s.length+1},(_,i)=>run([s.slice(0,i),s.slice(i)].values()))`,
        expected: Array.from({ length: 9 }, () => [
          ["", "a|b"],
          ["", "", ""],
        ]),
      },
    ],
  }),
  repair({
    id: "quote-index",
    category: "Performance",
    difficulty: "Hard",
    prompt: `Build an immutable as-of price index. Rows are unsorted [symbol,timestamp,price] triples. For each query return the last price at or before its timestamp, or null. At equal times the later input row wins. Snapshot at construction, preserve inputs and avoid rescanning source rows: read each triple at most twice. Target logarithmic lookup per symbol. Timestamps and prices are finite integers.`,
    contract: `export type Quote=readonly [string,number,number];
export type Contract=(rows:readonly Quote[])=> (symbol:string,time:number)=>number|null;`,
    starter: `import type {Contract} from './contract.ts';
export const service:Contract=rows=>(key,t)=>rows.findLast(([s,time])=>s===key&&time<=t)?.[2]??null;`,
    checks: [
      {
        name: "unsorted rows and tie break",
        driver: `const q=run(Object.freeze([['a',4,1],['a',4,2],['a',1,3],['a',8,4]]));return [0,1,4,7,8,9].map(t=>q('a',t))`,
        expected: [null, 3, 2, 2, 4, 4],
      },
      {
        name: "zero prices and symbol boundaries",
        driver: `const q=run([['constructor',-1,0],['',-2,9]]);return [q('',0),q('constructor',0),q('other',0),run([])('',1)]`,
        expected: [9, 0, null, null],
      },
      {
        name: "snapshot after input changes",
        driver: `const rows=[['s',2,12]],q=run(rows);rows[0][2]=15;rows.push(['s',3,17]);return [q('s',2),q('s',99)]`,
        expected: [12, 12],
      },
      {
        name: "source read budget",
        driver: `const hits=Array(512).fill(0);const a=hits.map((_,i)=>['x',i,i]);const q=run(new Proxy(a,{get(t,k){if(typeof k==='string'&&/^\\d+$/.test(k))hits[+k]++;return t[k]}}));let sum=0;for(let i=0;i<512;i++)sum+=q('x',i);return [sum,Math.max(...hits)<=2]`,
        expected: [130816, true],
      },
    ],
  }),
  repair({
    id: "resume-feed",
    category: "Debugging",
    difficulty: "Hard",
    prompt: `Clients miss rows when paginating a feed. Repair the exclusive cursor and lookahead logic. Sort visible rows by descending timestamp then ascending ID (JavaScript string order); IDs are unique. A cursor is [time,id], even if the row is gone or now hidden. Return at most limit visible IDs strictly after it. next is the last returned row's cursor only when more visible rows remain, otherwise null. limit is a positive integer. Preserve all inputs.`,
    contract: `export type Row=readonly [time:number,id:string,hidden:boolean];
export type Cursor=readonly [number,string];
export type Contract=(rows:readonly Row[],limit:number,after:Cursor|null)=>{ids:string[];next:Cursor|null};`,
    helpers: {
      "order.ts": `import type {Cursor} from './contract.ts';
export function compare(a:Cursor,b:Cursor){return b[0]-a[0]}`,
    },
    starter: `import type {Contract} from './contract.ts';
import {compare} from './order.ts';
export const service:Contract=(rows,limit,after)=>{
 const page=rows.filter(r=>!after||compare([r[0],r[1]],after)>0).slice(0,limit).filter(r=>!r[2]);
 const last=page.at(-1);return {ids:page.map(r=>r[1]),next:last?[last[0],last[1]]:null};
};`,
    checks: [
      {
        name: "tied timestamps and stable traversal",
        driver: `const a=Object.freeze([[2,'z',false],[1,'a',false],[2,'A',false],[2,'m',false]]);const p=run(a,2,null);return [p,run(a,2,p.next)]`,
        expected: [
          { ids: ["A", "m"], next: [2, "m"] },
          { ids: ["z", "a"], next: null },
        ],
      },
      {
        name: "hidden rows before and after a page",
        driver: `return run([[4,'a',true],[3,'b',false],[2,'c',true],[1,'d',false],[0,'e',true]],2,null)`,
        expected: { ids: ["b", "d"], next: null },
      },
      {
        name: "resume from missing row",
        driver: `return run([[4,'a',false],[3,'b',false],[3,'d',false],[2,'z',false]],1,[3,'c'])`,
        expected: { ids: ["d"], next: [3, "d"] },
      },
      {
        name: "end of stream and empty identifiers",
        driver: `return [run([],2,null),run([[0,'',false],[0,'a',false]],1,null),run([[0,'a',false]],1,[0,'a'])]`,
        expected: [
          { ids: [], next: null },
          { ids: [""], next: [0, ""] },
          { ids: [], next: null },
        ],
      },
    ],
  }),
  repair({
    id: "rollout-path",
    category: "Deployment planning",
    difficulty: "Expert",
    prompt: `Deploy a compatible reader/writer pair. Each edge [component,from,to] updates just that component, in the given direction. Only states in allowed may be visited. Return the fewest edge indices (zero-based) taking start to goal, breaking ties by lexicographically smallest numeric index sequence. Intermediate versions, repeated component changes and cycles are possible. Return null for an invalid endpoint or unreachable goal. Names are arbitrary strings. Preserve inputs.`,
    contract: `export type State=readonly [reader:string,writer:string];
export type Edge=readonly [component:0|1,from:string,to:string];
export type Contract=(start:State,goal:State,allowed:readonly State[],edges:readonly Edge[])=>number[]|null;`,
    starter: `import type {Contract} from './contract.ts';
export const service:Contract=(start,goal,allowed,edges)=>{const state=[...start],steps:number[]=[];for(const [i,[k,from,to]] of edges.entries()){if(state[k]===from&&goal[k]===to){steps.push(i);state[k]=to}}return state.join(':')===goal.join(':')?steps:null};`,
    checks: [
      {
        name: "bridge release and forbidden intermediate",
        driver: `return run(['1','1'],['2','2'],[['1','1'],['b','1'],['b','2'],['2','2']],[[0,'1','2'],[1,'1','2'],[0,'1','b'],[0,'b','2']])`,
        expected: [2, 1, 3],
      },
      {
        name: "shortest path before edge order",
        driver: `return run(['a','w'],['z','w'],['a','b','z','c'].map(r=>[r,'w']),[[0,'a','b'],[0,'b','z'],[0,'a','z'],[0,'a','c']])`,
        expected: [2],
      },
      {
        name: "numeric tie breaking and cycles",
        driver: `return run(['a','x'],['b','y'],[['a','x'],['b','x'],['a','y'],['b','y']],[[0,'a','a'],[1,'y','x'],[1,'x','y'],...Array(7).fill([0,'x','x']),[0,'a','b']])`,
        expected: [2, 10],
      },
      {
        name: "ambiguous names and invalid endpoints",
        driver: `const a=['a:b','c'],b=['a','b:c'];return [run(a,b,[a,b],[]),run(a,a,[],[]),run(a,a,[a],[]),run(a,b,[a],[[0,'a:b','a']])]`,
        expected: [null, null, [], null],
      },
    ],
  }),
];

const logs: Record<string, unknown[]> = {
  normal: [
    "open",
    "peer",
    1,
    "queued1",
    "step",
    2,
    "closing",
    "queued2",
    "flush",
    "closed",
    "done",
    "ok",
  ],
  break: [
    "open",
    "peer",
    1,
    "queued1",
    "closing",
    "flush",
    "closed",
    "done",
    "ok",
  ],
  fault: [
    "open",
    "peer",
    1,
    "queued1",
    "step",
    "closing",
    "flush",
    "closed",
    "done",
    "read",
  ],
  "flush-error": [
    "open",
    "peer",
    1,
    "queued1",
    "closing",
    "flush",
    "done",
    "write",
  ],
};
export const advanced: Pilot[] = [
  ...advancedRepairs,
  {
    id: "generator-drain",
    category: "Code tracing",
    difficulty: "Expert",
    allowed: ["output.json"],
    prompt:
      "Predict the exact JSON array printed by main.mjs in four independent Node.js 26 runs. Replace output.json with an object mapping normal, break, fault and flush-error to their arrays. Explain microtask and cleanup ordering in the answer.",
    files: {
      "output.json": "{}",
      "source.mjs": `export const log=[];
export const tick=s=>Promise.resolve().then(()=>{log.push(s)});
export async function* source(mode){
 try{log.push('open');yield 1;await tick('step');if(mode==='fault')throw Error('read');yield 2;}
 finally{log.push('closing');await tick('flush');if(mode==='flush-error')throw Error('write');log.push('closed')}
}`,
      "main.mjs": `import {source,tick,log} from './source.mjs';
async function read(mode){
 try{for await(const n of source(mode)){log.push(n);void tick('queued'+n);if(mode==='break'||mode==='flush-error')break}return 'ok'}
 catch(e){return e.message}finally{await tick('done')}
}
const p=read(process.argv[2]);void tick('peer');log.push(await p);console.log(JSON.stringify(log));`,
    },
    checks: Object.entries(logs).map(([name, expected]) => ({
      name,
      expected,
      driver: "",
    })),
    rubric:
      "Expected output: " +
      JSON.stringify(logs) +
      ". Explain the distinctions between natural exhaustion, early return and cleanup failure.",
  },
];
