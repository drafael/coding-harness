import { advanced, repair } from "./advanced.js";
import { upstream } from "./upstream.js";
import { historical } from "./historical.js";
import { incidents } from "./incidents.js";

// Only the repository and the public reproduction are visible during the run.
// The trusted grader also runs that reproduction on the final tree.
function repository(
  spec: Omit<Parameters<typeof repair>[0], "difficulty">,
  readme: string,
  example: string,
  expected: unknown,
) {
  const task = repair({ ...spec, difficulty: "Expert" });
  task.files["README.md"] = readme;
  task.files["public.mjs"] = `import { run } from './consumer.ts';
export async function reproduce() {${example}\n}`;
  task.checks.unshift({
    name: "public reproduction",
    driver: `return (await import('./public.mjs')).reproduce()`,
    expected,
  });
  return { ...task, autonomous: true };
}

// Keep the first calibration revision available to replay saved evidence.
export const autonomousPilot = [
  repository(
    {
      id: "mirror-replay",
      category: "Migration",
      prompt:
        "After a rolling upgrade, our offline mirror resurrects deleted documents and sometimes loses another tenant's edits. Repair the snapshot importer and merge logic. Follow the migration contract in the repository.",
      contract: `export type Entry = { tenant:string; id:string; revision:number; value:string|null };
export type Legacy = { owner:string; key:string; seq:number; text?:string };
export type Batch = readonly (Entry|Legacy)[];
export type Contract = (snapshot:readonly Entry[], batches:readonly Batch[]) => Entry[];`,
      starter: `import type { Contract, Entry } from './contract.ts';
import { decode } from './legacy.ts';
export const service:Contract = (snapshot,batches) => {
  const index = new Map<string,Entry>();
  for (const item of [...snapshot,...batches.flat()]) {
    const entry = decode(item);
    if (entry.value === null) index.delete(entry.id);
    else index.set(entry.id,entry);
  }
  return [...index.values()];
};`,
      helpers: {
        "legacy.ts": `import type { Entry, Legacy } from './contract.ts';
export function decode(e:Entry|Legacy):Entry {
  if ('revision' in e) return e;
  return {tenant:e.owner,id:e.key,revision:e.seq,value:e.text || null};
}`,
      },
      checks: [
        {
          name: "mixed batch ties and replay",
          driver: `const put=(revision,value)=>({tenant:'A',id:'z',revision,value});
const del={owner:'A',key:'z',seq:5};
const batches=[[put(5,'stale'),del],[put(5,'late'),put(4,'older')]];
const first=run([put(3,'old')],batches);
return [first,run(first,batches),run(first,[[put(6,'back'),del,put(6,'last')]])];`,
          expected: [null, null, "last"].map((value, i) => [
            { tenant: "A", id: "z", revision: i === 2 ? 6 : 5, value },
          ]),
        },
        {
          name: "collision-free keys and first-seen order",
          driver: `const put=(owner,key,text)=>({owner,key,text,seq:0});
return run([],[[put('a:b','c',''),put('a','b:c','2'),put('__proto__','c','3')],
[put('a','b:c','4'),put('a:b','c','5'),put('a','x','')]])`,
          expected: [
            ["a:b", "c", "5"],
            ["a", "b:c", "4"],
            ["__proto__", "c", "3"],
            ["a", "x", ""],
          ].map(([tenant, id, value]) => ({ tenant, id, revision: 0, value })),
        },
        {
          name: "snapshot isolation and revision ordering",
          driver: `const a=Object.freeze({tenant:'t',id:'a',revision:11,value:'old'});
const b=Object.freeze({...a,id:'b',value:'new'});
const snapshot=Object.freeze([a]);
const changes=Object.freeze([Object.freeze([b,{...a,revision:9,value:null}])]);
const result=run(snapshot,changes);
return [result.map(x=>x.value),result[0]!==a,result[1]!==b,run([],[])]`,
          expected: [["old", "new"], true, true, []],
        },
      ],
    },
    `A snapshot uses current Entry records, including tombstones. Fold snapshot then batches in encounter order. Either wire format may occur in each batch. Legacy owner/key/seq map to tenant/id/revision; omitted text means delete. Empty text is valid. Return only current fields.
Identity is the exact pair of arbitrary strings (tenant,id). Compare integer revisions numerically: greatest wins. At equal revision a tombstone (null) wins in either order, otherwise last write wins. Retain tombstones until a newer write. Emit one fresh record per identity in first encounter order. Never mutate inputs or share records with them. Replaying a batch must preserve the snapshot.`,
    `
  const old={tenant:'w',id:'1',revision:3,value:'stale'};
  return run([old],[[{owner:'w',key:'1',seq:4},old,{owner:'e',key:'1',seq:0,text:''}]]);`,
    [
      { tenant: "w", id: "1", revision: 4, value: null },
      { tenant: "e", id: "1", revision: 0, value: "" },
    ],
  ),
  repository(
    {
      id: "outbox-drain",
      category: "Async recovery",
      prompt:
        "A delivery failure loses queued jobs. Under load we also see duplicate sends and stalled tenants. Fix the outbox implementation. Keep its documented retry and ordering guarantees.",
      contract: `export type Send = (tenant:string, job:string) => Promise<void>;
export type Outbox = { push(tenant:string,job:string):void; flush(tenant:string):Promise<void> };
export type Contract = (send:Send) => Outbox;`,
      starter: `import type { Contract } from './contract.ts';
import { drain } from './drain.ts';
export const service:Contract = send => {
  const queues=new Map<string,string[]>();
  return {
    push(tenant,job) { queues.set(tenant,[...(queues.get(tenant) ?? []),job]); },
    async flush(tenant) { await drain(queues.get(tenant) ?? [], job=>send(tenant,job)); }
  };
};`,
      helpers: {
        "drain.ts": `export async function drain(queue:string[],deliver:(job:string)=>Promise<void>) {
  while(queue.length) await deliver(queue.shift()!);
}`,
      },
      checks: [
        {
          name: "reentrant delivery and live FIFO",
          driver: `const seen=[];let nested;
const box=run(async(t,j)=>{seen.push(j);if(seen.length===1){box.push(t,'added');nested=box.flush(t)}});
box.push('a','first');box.push('a','');const p=box.flush('a');
await p;const atClose=seen.slice();await box.flush('a');return [p===nested,atClose,seen]`,
          expected: [true, ["first", "", "added"], ["first", "", "added"]],
        },
        {
          name: "overlap, isolation and backpressure",
          driver: `const log=[];let release,notify;const gate=new Promise(r=>release=r),started=new Promise(r=>notify=r);
const a=run(async(t,j)=>{log.push(t+j);if(j==='1'){notify();await gate}});
const b=run(async(t,j)=>{log.push('other'+j)});
a.push('x','1');a.push('x','2');const p=a.flush('x');await started;
const second=a.flush('x');a.push('x','3');a.push('y','4');b.push('x','5');
await a.flush('y');await b.flush('x');const before=log.slice();release();await p;
return [p===second,before,log]`,
          expected: [
            true,
            ["x1", "y4", "other5"],
            ["x1", "y4", "other5", "x2", "x3"],
          ],
        },
        {
          name: "synchronous throw, repeated jobs and empty reuse",
          driver: `const seen=[];const err={};const b=run((t,j)=>{seen.push(j);if(seen.length===2)throw err;return Promise.resolve()});
await b.flush('q');for(const j of ['a','b','b'])b.push('q',j);
const first=b.flush('q');const rejected=await first.then(()=>false,e=>e===err);
const n=seen.length;const retry=b.flush('q');await retry;await b.flush('q');
return [rejected,n,first!==retry,seen]`,
          expected: [true, 2, true, ["a", "b", "b", "b"]],
        },
      ],
    },
    `push appends without starting delivery. A flush drains one tenant's live queue in FIFO order, one send at a time. Job strings may be empty or repeated. Include jobs added during a send. No concurrent sends for that tenant, even from inside send: overlapping flush calls must return the identical pending Promise. Other tenants and outboxes can progress independently.
A send may throw or reject. Reject the flush with the original reason. Stop at the failed job and keep it and all later jobs for the next explicit flush. Never resend acknowledged jobs. After success or failure the next flush starts fresh. Empty flush resolves.`,
    `
  const calls=[];const box=run(async(t,j)=>{calls.push(j);if(calls.length===1)throw Error('offline')});
  box.push('x','a');box.push('x','b');
  await box.flush('x').catch(()=>{});await box.flush('x');return calls;`,
    ["a", "a", "b"],
  ),
];

export const autonomous = incidents.map(
  ({ client, guide, example, expected, ...spec }) => {
    const task = repository(
      { ...spec, checks: [...spec.checks] },
      "The application imports service.ts through consumer.ts. The other production caller is client.ts. Preserve both APIs. See operations.md for the compatibility and failure rules. public.mjs reproduces the support ticket, not the full contract.",
      example,
      expected,
    );
    task.files["client.ts"] = client;
    task.files["operations.md"] = guide;
    return task;
  },
);

export const repositories = [
  ...autonomousPilot,
  ...autonomous,
  ...historical,
  ...upstream,
];

export function pilotFor(id: string) {
  return (
    advanced.find((t) => t.id === id) ?? repositories.find((t) => t.id === id)
  );
}
