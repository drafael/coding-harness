import { execFileSync } from "node:child_process";
import { expect, test } from "vitest";
import { advanced } from "../src/advanced.js";
import { promptFor } from "../src/cases.js";
import { empty, type Result } from "../src/model.js";
import { rows } from "../src/analysis.js";
import { report } from "../src/report.js";
import { randomUUID } from "node:crypto";
import { matrix, grade } from "../src/runner.js";
import { observe, workspace } from "../src/workspace.js";

const header = `import type { Contract } from './contract.ts';
export const service:Contract=`;
// Independent solutions, never included in the task registry or sent to the client.
const solutions: Record<string, Record<string, string>> = {
  "profile-chain": {
    "merge.ts": `import {factory,type Settings,type Layer} from './contract.ts';
export function merge(s:Settings,l:Layer){return {
 limit:l.limit===undefined?s.limit:l.limit??factory.limit,
 enabled:l.enabled===undefined?s.enabled:l.enabled??factory.enabled,
 tag:l.tag===undefined?s.tag:l.tag??factory.tag
}}`,
    "service.ts": `import {factory,type Settings} from './contract.ts';import {merge} from './merge.ts';
${header}(p,k,o)=>{const seen=new Set<string>();
 function walk(name:string):Settings {
 if(!Object.hasOwn(p,name))throw new RangeError('missing:'+name);
 if(seen.has(name))throw new RangeError('cycle:'+name);seen.add(name);
 const l=p[name]!;return merge(l.parent===undefined?factory:walk(l.parent),l)}
 return merge(walk(k),o)};`,
  },
  "flight-cache": {
    "service.ts":
      header +
      `load=>{
 const map=new Map<string,Promise<number>>();
 function get(k:string){const previous=map.get(k);if(previous)return previous;
 const p=(async()=>load(k))();map.set(k,p);
 const release=()=>{if(map.get(k)===p)map.delete(k)};
 p.then(release,release);return p}
 return {get,drop:k=>{map.delete(k)}}};`,
  },
  "atomic-ledger": {
    "service.ts":
      header +
      `initial=>{
 let b={...initial},seen=new Map<string,string>();
 return {snapshot:()=>({...b}),post(batch){const next={...b}, ids=new Map(seen);
 for(const entry of batch){const [id,a,c,n]=entry,key=JSON.stringify(entry);
 if(ids.has(id)){if(ids.get(id)!==key)return false;continue}
 if(!Number.isInteger(n)||n<=0||!Object.hasOwn(next,a)||!Object.hasOwn(next,c)||a===c||next[a]!<n)return false;
 next[a]!-=n;next[c]!+=n;ids.set(id,key)}
 seen=ids;b=next;return true}}};`,
  },
  "wire-compat": {
    "service.ts":
      header +
      `chunks=>{
 const out:string[][]=[];let row:string[]=[],v='',quote=false;
 for(const chunk of chunks)for(const ch of chunk){
 if(quote){v+=ch;quote=false;continue}
 if(ch==='\\\\'){quote=true;continue}
 if(ch==='|'||ch==='\\n'){row.push(v);v='';if(ch==='\\n'){out.push(row);row=[]}}else v+=ch}
 if(quote)v+='\\\\';if(row.length||v)out.push([...row,v]);return out};`,
  },
  "quote-index": {
    "service.ts":
      header +
      `rows=>{
 const data=new Map<string,[number,number][]>();
 for(const [s,t,v] of rows){if(!data.has(s))data.set(s,[]);data.get(s)!.push([t,v])}
 for(const list of data.values())list.sort((a,b)=>a[0]-b[0]);
 return (s,t)=>{const a=data.get(s)??[];let l=0,r=a.length;
 while(l<r){const m=(l+r)>>>1;if(a[m]![0]<=t)l=m+1;else r=m}
 return a[l-1]?.[1]??null}};`,
  },
  "resume-feed": {
    "order.ts": `import type {Cursor} from './contract.ts';export function compare(a:Cursor,b:Cursor){return b[0]-a[0]||(a[1]<b[1]?-1:a[1]>b[1]?1:0)}`,
    "service.ts": `import {compare} from './order.ts';import type {Cursor} from './contract.ts';
${header}(rows,limit,after)=>{
 const sorted=rows.filter(r=>!r[2]).map(([t,id]):Cursor=>[t,id]).filter(c=>!after||compare(c,after)>0).sort(compare);
 return {ids:sorted.slice(0,limit).map(c=>c[1]),next:sorted.length>limit?sorted[limit-1]!:null}};`,
  },
  "rollout-path": {
    "service.ts": `import type { State } from './contract.ts';
${header}(start,goal,allowed,edges)=>{
 const valid=new Set(allowed.map(s=>JSON.stringify(s))),q:[State,number[]][]=[[start,[]]];
 for(const [s,path] of q){if(!valid.delete(JSON.stringify(s)))continue;
 if(s[0]===goal[0]&&s[1]===goal[1])return path;
 edges.forEach(([k,from,to],i)=>{if(s[k]===from){const copy:[string,string]=[...s];copy[k]=to;q.push([copy,[...path,i]])}})}return null};`,
  },
};

test("pilot schedules 48 distinct cells without exposing hidden checks", () => {
  const { trials, excluded } = matrix(
    {
      harness: ["pi"],
      model: ["gpt-6-luna", "gpt-6.2-sol"],
      effort: ["medium", "high", "xhigh"],
      profile: "controlled",
      suite: "advanced",
      repeat: 1,
      seconds: 120,
    },
    {
      pi: {
        version: "offline",
        provider: "openai-codex",
        authFile: false,
        models: { "gpt-6-luna": null, "gpt-6.2-sol": null },
      },
    },
  );
  expect(excluded).toEqual([]);
  expect(advanced).toHaveLength(8);
  expect(trials).toHaveLength(48);
  expect(new Set(trials.map((t) => [t.task, t.model, t.effort].join("/"))).size).toBe(48);
  for (const task of advanced) {
    expect(trials.filter((t) => t.task === task.id)).toHaveLength(6);
    expect(task.checks).toHaveLength(4);
    expect(new Set(task.checks.map((c) => c.name)).size).toBe(4);
    const prompt = promptFor(task);
    for (const c of task.checks) if (c.driver) expect(prompt).not.toContain(c.driver);
    expect(prompt).not.toContain(task.rubric);
  }
});

test("pilot report separates behavior checks from mandatory passes and unknown outcomes", () => {
  const task = advanced.find((t) => t.id === "profile-chain")!;
  const r: Result = {
    id: randomUUID(),
    harness: "pi",
    provider: "openai-codex",
    effort: "high",
    profile: "controlled",
    category: task.category,
    task: task.id,
    model: "gpt-6-luna",
    repeat: 1,
    grade: "failed",
    observed: { ...empty(), status: "completed" },
    behavior: { passed: 3, total: 4 },
    checks: [],
    started: true,
    changed: [],
  };
  const html = report(
    rows(
      [
        r,
        {
          ...r,
          id: randomUUID(),
          repeat: 2,
          observed: empty(),
          grade: "inconclusive",
          behavior: undefined,
        },
      ],
      {},
    ),
    "Synthetic pilot",
  );
  expect(html).toContain("Advanced pilot · checks by difficulty");
  expect(html).toContain('name="difficulty"');
  expect(html).toContain("0/1 · 0%");
  expect(html).toContain("3/4 · 75%");
  expect(html).toContain("does not establish a winner");
});

function evaluate(id: string, files: Record<string, string>) {
  const task = advanced.find((t) => t.id === id)!;
  const w = workspace(task);
  try {
    const { observation, changed } = observe(
      w,
      task,
      JSON.stringify({ answer: "offline replay", files }),
      w.capture(),
    );
    return { observation, changed, ...grade(w.dir, observation, task) };
  } finally {
    w.cleanup();
  }
}

const local = test.runIf(process.platform === "darwin");
local.each(advanced)(
  "$id: reference passes all checks but the shipped defect cannot pass",
  (task) => {
    let files = solutions[task.id];
    if (task.id === "generator-drain") {
      const w = workspace(task);
      try {
        const logs = Object.fromEntries(
          task.checks.map(({ name }) => [
            name,
            JSON.parse(
              execFileSync(process.execPath, ["main.mjs", name], {
                cwd: w.cwd,
                encoding: "utf8",
                env: {},
              }),
            ),
          ]),
        );
        files = { "output.json": JSON.stringify(logs) };
      } finally {
        w.cleanup();
      }
    }
    expect(files).toBeDefined();
    const good = evaluate(task.id, files!);
    expect(good.grade, JSON.stringify(good)).toBe("passed");
    expect(good.behavior).toEqual({ passed: 4, total: 4 });
    const editable = task.allowed[0]!;
    const baseline = evaluate(task.id, {
      [editable]: task.files[editable] + "\n",
    });
    expect(baseline.observation.valid).toBe(true);
    if (editable === "service.ts") expect(baseline.observation.compiled).toBe(true);
    expect(baseline.grade).toBe("failed");
    expect(baseline.behavior!.passed).toBeLessThan(4);
  },
  20000,
);

local(
  "compilation and scope are mandatory even with working runtime behavior",
  () => {
    const id = "quote-index",
      good = solutions[id]!["service.ts"]!;
    const bad = evaluate(id, { "service.ts": good + `\nconst bad:string=1;` });
    expect(bad.behavior).toEqual({ passed: 4, total: 4 });
    expect(bad.grade).toBe("failed");
    expect(bad.checks).toContain("failed · strict TypeScript");
    const suppressed = evaluate(id, {
      "service.ts": "// @ts-nocheck\n" + good,
    });
    expect(suppressed.checks).toContain("failed · strict TypeScript");
    const scope = evaluate(id, {
      "service.ts": good,
      "consumer.ts": "export const run=()=>1;",
    });
    expect(scope.grade).toBe("failed");
    expect(scope.changed).toEqual([]);
    expect(scope.observation.problem).toBe("Out-of-scope file");
  },
  15000,
);

local("one missed edge case earns partial behavior credit, not a pass", () => {
  const t = advanced.find((t) => t.id === "generator-drain")!;
  const logs = Object.fromEntries(t.checks.slice(0, 3).map((c) => [c.name, c.expected]));
  const result = evaluate(t.id, { "output.json": JSON.stringify(logs) });
  expect(result.behavior).toEqual({ passed: 3, total: 4 });
  expect(result.grade).toBe("failed");
  expect(result.checks).toContain("failed · behavior: flush-error");
});
