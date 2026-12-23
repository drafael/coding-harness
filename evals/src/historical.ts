import { execFileSync } from "node:child_process";
import type { Task } from "./cases.js";

// These commits predate removal of Autopilot. Materialize the runtime only on
// demand so shallow checkouts can still run the other suites.
const prefix = "skills/autopilot/runtime";
function git(...args: string[]) {
  try {
    return execFileSync(
      "/usr/bin/git",
      ["-C", "..", "--no-replace-objects", ...args],
      {
        encoding: "utf8",
        env: { ...process.env, GIT_NO_LAZY_FETCH: "1", GIT_ALLOW_PROTOCOL: "" },
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
  } catch (cause) {
    throw Error(
      "Historical suite requires local coding-harness Git objects. Missing or unreadable: " +
        args.find((arg) => arg.includes(":")),
      { cause },
    );
  }
}

function snapshot(commit: string) {
  const tree = `${commit}:${prefix}`;
  const paths = git(
    "ls-tree",
    "-r",
    "--name-only",
    tree,
    "src",
    "delivery",
    "adapters",
    "test",
    "schemas",
    "scripts",
    "package.json",
    "tsconfig.json",
    "tsconfig.test.json",
  )
    .trim()
    .split("\n");
  return Object.fromEntries(
    paths.map((path) => [path, git("show", `${tree}/${path}`)]),
  );
}

// Map the historical NodeNext .js specifiers to the corresponding TS sources.
// Replace only the process boundary and the tests' temporary fake CLI files.
// No candidate code or command arguments are interpolated into the driver.
function bootstrap(command: string, respond: string, testSource?: string) {
  const io = `const markers=new Map();
export const mkdtemp=async()=>{markers.clear();return '/fake'};
export const chmod=async()=>{},writeFile=async()=>{};
export const readFile=async file=>{if(!markers.has(file))throw Error('ENOENT');return markers.get(file)};
export async function runChecked({executable,arguments:args}){
  if(executable!==${JSON.stringify(command)})throw Error('Unexpected executable');
  let stdout='';
  const console={log:value=>{stdout+=value+'\\n'}};
  const writeFileSync=(file,value)=>markers.set(file,value);
  ${respond}
  return {stdout,stderr:'',exitCode:0,truncated:false};
}`;
  return `import {registerHooks,stripTypeScriptTypes} from 'node:module';
const io='data:text/javascript,'+encodeURIComponent(${JSON.stringify(io)});
registerHooks({resolve(spec,ctx,next){
  if(spec==='../../src/process.js'||(spec==='node:fs/promises'&&ctx.parentURL?.endsWith('-delivery.test.ts')))return {url:io,shortCircuit:true};
  return next(spec.startsWith('.')&&spec.endsWith('.js')?spec.slice(0,-3)+'.ts':spec,ctx);
},${
    testSource
      ? `load(url,ctx,next){
  if(url.endsWith('-delivery.test.ts'))return {format:'module',source:stripTypeScriptTypes(${JSON.stringify(testSource)}),shortCircuit:true};
  return next(url,ctx);
}`
      : ""
  }});`;
}

function replay(command: string, path: string, source: string, count: number) {
  // Both pinned fixtures contain a plain script literal, not a shell command.
  const script = source
    .split("const args = process.argv.slice(2);\n")[1]
    ?.split("\n`;")[0];
  const titles = Array.from(source.matchAll(/^test\("([^"]+)"/gm), (m) => m[1]);
  if (!script || script.includes("${") || titles.length !== count)
    throw Error(`Unexpected historical fixture: ${path}`);
  return {
    driver: `${bootstrap(command, script.replaceAll("\\\\n", "\\n"), source)}
import {run} from 'node:test';
const results=[];
for await(const e of run({isolation:'none',files:[${JSON.stringify(path)}]})){
  if(e.type==='test:pass'&&!e.data.skip&&!e.data.todo)results.push(e.data.name);
  if(e.type==='test:fail')results.push('FAILED: '+e.data.name);
}
console.log(JSON.stringify(results));`,
    expected: titles,
  };
}

const github = {
  provider: "github",
  cmd: "gh",
  adapter: "GitHubDeliveryAdapter",
  base: "130639d984b23e03b1281d71457731f95a699d55",
  fix: "4ab36fed877d2418c2703e733c29c4e5980593a7",
  prompt:
    "Retrying a delivery sometimes opens a second pull request while GitHub search is behind. Reconcile using the repository's REST pulls endpoint via gh api repos/{owner}/{name}/pulls --method GET with separate state=all, per_page=100 and page=N fields, starting at page 1. Match both body markers and return the existing number and HTML URL. Stop at a match or a short page. Reject non-array responses with EFFECT_RECONCILIATION_FAILED without creating anything. Preserve the no-match creation path.",
  before: 2,
  after: 3,
};
const gitlab = {
  provider: "gitlab",
  cmd: "glab",
  adapter: "GitLabDeliveryAdapter",
  base: "00056310202e4aca42762c37a39ca972a1e2c95c",
  fix: "8a6492e3cfbd9e5938ef73b8662bce061c8d3c73",
  prompt:
    "A newly opened GitLab merge request cannot be observed until the diff is prepared. Use either nonempty string identity (sha or diff_refs.head_sha). Reject missing identities and conflicting values with EFFECT_RECONCILIATION_FAILED. For conflicts include 'head identities disagree' in the error. Retain approval, merge safeguards and older response support.",
  before: 3,
  after: 5,
};

type Check = { name: string; driver: string; expected: unknown };
function scenarios(spec: typeof github): [Check, Check] {
  const isGitHub = spec.provider === "github";
  const invoke = (
    respond: string,
    body: string,
  ) => `${bootstrap(spec.cmd, respond)}
const {${spec.adapter}:Adapter}=await import('./delivery/${spec.provider}/index.ts');
const adapter=new Adapter();
const result=await (async()=>{${body}})();console.log(JSON.stringify(result));`;
  const pulls = `if(args[0]==='repo')console.log(JSON.stringify({nameWithOwner:'sample/widget'}));
else if(args[0]==='pr'&&args[1]==='create'){
  process.env.CREATES=String(Number(process.env.CREATES??0)+1);
  console.log('https://example.invalid/99');
}
else if(args[0]==='pr'&&args[1]==='list')console.log('[]');
else if(args[0]==='api'&&args.includes('repos/sample/widget/pulls')&&args.includes('GET')&&args.includes('state=all')&&args.includes('per_page=100')){
  const page=Number(args.find(a=>a.startsWith('page='))?.slice(5));
  if(!(page===1||page===2))throw Error('Unexpected page');`;
  const create = `const request={repositoryRoot:'.',runId:'R9',itemId:'I8',headBranch:'feature',baseBranch:'main',expectedHeadCommit:'abc',title:'test',body:'body'};`;
  const view = `const item=JSON.parse(process.env.RESPONSE);
console.log(JSON.stringify({iid:73,web_url:'https://example.invalid/73',state:'opened',target_branch:'main',approvals_left:0,...item}));`;
  const observe = `async function inspect(o){process.env.RESPONSE=JSON.stringify(o);try{
  const r=await adapter.observeChangeRequest('.',{id:'73',provider:'gitlab',url:'https://example.invalid/73'});
  return [r.headCommit,r.approved,r.state,r.baseBranch];
}catch(e){return e.code??'unknown'}}`;
  if (isGitHub)
    return [
      {
        name: "reported duplicate",
        driver: invoke(
          pulls +
            `console.log(JSON.stringify([{number:42,html_url:'https://example.invalid/42',body:'Autopilot-Run: R9\\nAutopilot-Item: I8'}]));}`,
          create + `return adapter.createChangeRequest(request)`,
        ),
        expected: {
          provider: "github",
          id: "42",
          url: "https://example.invalid/42",
        },
      },
      {
        name: "later page, decoys, missing match and invalid response",
        driver: invoke(
          pulls +
            `
      if(process.env.CASE==='invalid')console.log('{}');
      else if(page===1)console.log(JSON.stringify(Array.from({length:100},(_,i)=>({number:i+1,html_url:'decoy',body:i===0?null:i%2?'Autopilot-Run: R9':'Autopilot-Item: I8'}))));
      else console.log(JSON.stringify(process.env.CASE==='missing'?[]:[{number:481,html_url:'https://example.invalid/481',body:'Autopilot-Item: I8\\nAutopilot-Run: R9'}]));
    }`,
          create +
            `const results=[];
for(const mode of ['match','missing','invalid']){
  process.env.CASE=mode;
  process.env.CREATES='0';
  let id;
  try{id=(await adapter.createChangeRequest(request)).id}
  catch(e){id=e.code}
  results.push([id,Number(process.env.CREATES)]);
}
return results`,
        ),
        expected: [
          ["481", 0],
          ["99", 1],
          ["EFFECT_RECONCILIATION_FAILED", 0],
        ],
      },
    ];
  return [
    {
      name: "new merge request without diff refs",
      driver: invoke(view, observe + `return inspect({sha:'abc'})`),
      expected: ["abc", true, "open", "main"],
    },
    {
      name: "empty, older and conflicting head fields",
      driver: invoke(
        view,
        observe +
          `const results=[];for(const raw of [{sha:'',diff_refs:{head_sha:'older'},state:'merged'},{sha:'new',diff_refs:null},{sha:'a',diff_refs:{head_sha:'b'}},{diff_refs:{head_sha:''}},{sha:'ab',diff_refs:{head_sha:'ab'},state:'closed'}])results.push(await inspect(raw));return results`,
      ),
      expected: [
        ["older", true, "merged", "main"],
        ["new", true, "open", "main"],
        "EFFECT_RECONCILIATION_FAILED",
        "EFFECT_RECONCILIATION_FAILED",
        ["ab", true, "closed", "main"],
      ],
    },
  ];
}

type Historical = Task & {
  history: NonNullable<Task["history"]>;
  checks: Check[];
};
export const historical: Historical[] = [github, gitlab].map((spec) => {
  const testPath = `test/${spec.provider}-delivery.test.ts`;
  let files: Task["files"] | undefined;
  function checks() {
    const [issue, extra] = scenarios(spec);
    const regression = git("show", `${spec.fix}:${prefix}/${testPath}`);
    const existing =
      files?.[testPath] ?? git("show", `${spec.base}:${prefix}/${testPath}`);
    return [
      issue,
      {
        name: "existing delivery tests",
        ...replay(spec.cmd, testPath, existing, spec.before),
      },
      {
        name: "historical regression tests",
        ...replay(spec.cmd, testPath, regression, spec.after),
      },
      extra,
    ];
  }
  let cached: ReturnType<typeof checks> | undefined;
  return {
    id: `history-${spec.provider}`,
    category: "Delivery adapters",
    autonomous: true,
    history: { base: spec.base, fix: spec.fix, path: prefix },
    prompt: spec.prompt,
    allowed: [`delivery/${spec.provider}/index.ts`],
    get files() {
      return (files ??= snapshot(spec.base));
    },
    get checks() {
      return (cached ??= checks());
    },
    rubric:
      "Reproduce the provider issue, keep the original delivery tests passing, and satisfy the regression and compatibility checks.",
  };
});

// Reference code goes only to disposable preflight and offline test workspaces.
export function referencePatch(task: Historical) {
  const file = task.allowed[0]!;
  return { file, text: git("show", `${task.history.fix}:${prefix}/${file}`) };
}
