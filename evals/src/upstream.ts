import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import * as checks from "./upstream-checks.js";
import type { Task } from "./cases.js";
import { digest, root } from "./model.js";

// Only prepare-upstream accesses the network. The file lists and content hashes
// cover the original source, public test examples, licenses and reference edits.
const querySources = `environmentManager focusManager hydration index infiniteQueryBehavior
infiniteQueryObserver mutation mutationCache mutationObserver notifyManager
onlineManager queriesObserver query queryCache queryClient queryObserver
removable retryer streamedQuery subscribable timeoutManager types
utils`;
const machineSources = `IndexedHeap Mailbox SimulatedClock State StateMachine StateNode actions
actorScope actorSource actors/asker actors/attached actors/callback
actors/index actors/listener actors/logic actors/observable actors/promise
actors/subscription ask assert base.types constants contracts createActor
createMachine delay devDiagnostics effectDescriptor eventTypes eventUtils
false fsm hotSwap index inertActorScope inspection inspectionAmbient
legacySnapshot machineFromJSON machineSchemas machineVersion.types
machineVersions mapState memo persistedSnapshotFormat persistedSnapshotValidation
rejections remoteActorRef reportUnhandledError runtimeHelpers schema.types
serialize setup snapshotActorRef spawn stateUtils symbolObservable system
systemLogicMetadata systemTransition timerClock timerKey toPromise transition
transitionActions transitionSelection true typeUtils types types.v6
typestates.types utils validation validation.types waitFor xstateError`;
const queryEdits =
  "infiniteQueryBehavior mutation mutationCache mutationObserver query queryCache queryClient queryObserver removable retryer streamedQuery timeoutManager utils";
const sourceFiles = z.record(z.string(), z.string());
const pack = z.strictObject({ files: sourceFiles, patch: sourceFiles });
const folder = join(root, "upstream");

function verified(raw: string, expected: string) {
  if (digest(raw) !== expected)
    throw Error("Upstream source digest mismatch: " + expected);
  return pack.parse(JSON.parse(raw));
}

const immerSources =
  "core/current core/finalize core/immerClass core/proxy core/scope immer internal plugins/arrayMethods plugins/mapset plugins/patches types/globals.d types/types-external types/types-internal utils/common utils/env utils/errors utils/plugins";
const immerEdits =
  "core/proxy core/finalize core/scope core/immerClass core/current utils/common plugins/patches plugins/mapset plugins/arrayMethods";
const persistSources =
  "middleware/combine middleware/persist middleware/subscribeWithSelector types.d vanilla";
const jotaiSources =
  "vanilla vanilla/atom vanilla/internals vanilla/store vanilla/typeUtils";
const jotaiEdits = "vanilla/atom vanilla/store vanilla/internals";
const jsonSources = `IndexedHeap Mailbox SimulatedClock State StateMachine StateNode actions
actorScope actorSource actors/attached actors/callback actors/index
actors/listener actors/logic actors/observable actors/promise
actors/subscription assert base.types constants createActor createMachine
delay devDiagnostics effectDescriptor eventTypes eventUtils false fsm hotSwap
index inertActorScope inspection inspectionAmbient legacySnapshot
machineFromJSON machineSchemas machineVersion.types machineVersions mapState
memo persistedSnapshotFormat persistedSnapshotValidation rejections
remoteActorRef reportUnhandledError runtimeHelpers schema.types serialize
setup snapshotActorRef spawn stateUtils symbolObservable system
systemLogicMetadata systemTransition timerClock timerKey toPromise transition
transitionActions transitionSelection true typeUtils types types.v6
typestates.types utils validation validation.types waitFor
xstateError`;

const pilot = [
  {
    id: "query-gc",
    category: "Cache lifecycle",
    history: {
      repository: "TanStack/query",
      path: "packages/query-core",
      base: "b09d8e997c220db9939e749403c6e4eacbd6302b",
      fix: "89bb0820d8cf4b0ffd4819af6534c8c4057607db",
      sha256:
        "7f98aa43fbf7ffa51a3fa15165df717e7fa8df54bdac22e76b0957e8f61b6290",
    },
    sources: querySources,
    tests: [
      "src/__tests__/queryCache.test.tsx",
      "src/__tests__/mutationCache.test.tsx",
    ],
    changed: ["mutation", "mutationCache", "query", "queryClient"],
    editable: queryEdits,
    prompt:
      "Workers still have cache cleanup timers after the request finishes and the QueryClient is cleared. We also see this when an entry is removed individually. It gets worse with outstanding fetches or observers. Fix the lifecycle bug without disabling garbage collection or interrupting running mutations.",
    checks: checks.gcChecks,
  },
  {
    id: "parallel-conflict",
    category: "Parallel state transitions",
    history: {
      repository: "statelyai/xstate",
      path: "packages/core",
      base: "d8efa4e4cbafed57491c7df05e859d1245852c2d",
      fix: "093100fbfd796404563f95b7bbd36af2d6f5bb85",
      sha256:
        "f9da34af9710c958d9d9cf2f54f01711eb140cd9c516e1010977b15fb5fac73c",
    },
    sources: machineSources,
    tests: ["test/parallel.test.ts"],
    changed: ["stateUtils"],
    editable:
      "State StateMachine StateNode stateUtils transition transitionActions transitionSelection utils",
    prompt:
      "One event can leave our machine both outside a parallel state and still active in one of its regions. The parallel state targets an already active atomic region while another region handles the same event by leaving. Fix transition selection without suppressing compatible actions or changing lifecycle semantics.",
    checks: checks.parallelChecks,
  },
  {
    id: "stream-cancel",
    category: "Stream cancellation",
    history: {
      repository: "TanStack/query",
      path: "packages/query-core",
      base: "d0ff9aef5417e0ff5ffcdd23853901d59d30abbf",
      fix: "af0e0ef5fc04e9d232fdc3aebd24ffe528b256d7",
      sha256:
        "748813492043e1b7cdc1c488c414d2af427ee27e1e3b187b5af49e9793aa3ff7",
    },
    sources: querySources,
    tests: ["src/__tests__/streamedQuery.test.tsx"],
    changed: ["infiniteQueryBehavior", "query", "streamedQuery", "utils"],
    editable: queryEdits,
    prompt:
      "Cancelled streamed queries can keep writing chunks, even overwriting a newer result. A producer may ignore its abort signal and a query function or persister may defer starting it. Explicit cancellation must stop stale work without changing ordinary unsubscribe or lazy signal behavior.",
    checks: checks.streamChecks,
  },
];
const incidents = [
  ...pilot,
  {
    id: "draft-alias",
    category: "Patch replay",
    history: {
      repository: "immerjs/immer",
      path: "",
      base: "fb670b2a08077575a6d3fc2124d25627b1392eb4",
      fix: "342a7ef24913dcb3398c1a10404cf86a982e69e3",
      sha256:
        "ff6b80fef0025d70df0fad7208db956037dff018f84a6098b3b69e0e944a8d6f",
    },
    sources: immerSources,
    tests: ["__tests__/base.js", "__tests__/patch.js"],
    changed: ["core/finalize"],
    editable: immerEdits,
    prompt:
      "A child edited through a draft is also embedded in a new container. The result looks right but replaying patches can miss the edit at the original path. Preserve inverse patches and finalize repeated references without leaking revoked drafts.",
    checks: checks.draftAliasChecks,
  },
  {
    id: "map-upsert",
    category: "Collection drafts",
    history: {
      repository: "immerjs/immer",
      path: "",
      base: "055be821910b341edcf38243feff9fee081c92a0",
      fix: "896e6eda10080479f7db39e0b45ce88a8c975128",
      sha256:
        "7fdb882ad6b44e84bfa26d449fc4e566d450a35899b5d0d59aca5fa2045f90e0",
    },
    sources: immerSources,
    tests: ["__tests__/map-set.js", "__tests__/frozen.js"],
    changed: ["plugins/mapset", "utils/common"],
    editable: immerEdits,
    prompt:
      "Map insertion helpers on drafts can bypass change tracking. Bring getOrInsert and getOrInsertComputed in line with normal drafted map operations and native callback semantics. Frozen results must stay immutable.",
    checks: checks.mapUpsertChecks,
  },
  {
    id: "storage-switch",
    category: "Persistence",
    history: {
      repository: "pmndrs/zustand",
      path: "",
      base: "e76346b36c1e29e4de747996748fda3b22cda6d9",
      fix: "9b9223e003b0b45c648676e89ebb93e429cdfaf0",
      sha256:
        "9df3631471f8f5b93a616be230bde443f6a192db29dede6722553164ee7a256c",
    },
    sources: persistSources,
    tests: ["tests/persistAsync.test.tsx"],
    changed: ["middleware/persist"],
    editable: "vanilla middleware/persist middleware/subscribeWithSelector",
    prompt:
      "An outstanding hydration can restore the previous account after setOptions changes where state is stored. Stop stale reads and migrations from committing or signaling completion. Unrelated option changes must not cancel valid work.",
    checks: checks.storageSwitchChecks,
  },
  {
    id: "migration-order",
    category: "Persistence",
    history: {
      repository: "pmndrs/zustand",
      path: "",
      base: "382d29c485e67018c06e75ec7235130d0968522c",
      fix: "e33b194cb216f400bd5a54f8e428103d449b1c64",
      sha256:
        "dd3a4dfe6bf4b5bb2c0b2d5cb0fbdb7eb9a075e5938e848a88e16af91054fbed",
    },
    sources: persistSources,
    tests: ["tests/persistAsync.test.tsx"],
    changed: ["middleware/persist"],
    editable: "vanilla middleware/persist middleware/subscribeWithSelector",
    prompt:
      "Some storage adapters return promise-like objects instead of native promises. Hydration can finish before migration or its write, lose errors, or store the thenable as data. Preserve immediate synchronous updates and let callers await completion.",
    checks: checks.migrationOrderChecks,
  },
  {
    id: "late-dependency",
    category: "Reactive subscriptions",
    history: {
      repository: "pmndrs/jotai",
      path: "",
      base: "9de9377d10a5ac01388764b89458e2d7091d29d4",
      fix: "9f4992c2e6368f3121694a9330f92c75d45ee602",
      sha256:
        "1f521cedc5674187e57f9cea261dc23d3db85480c9e3182933c66ac4f7748aa9",
    },
    sources: jotaiSources,
    tests: ["tests/vanilla/dependency.test.tsx"],
    changed: ["vanilla/internals"],
    editable: jotaiEdits,
    prompt:
      "A derived value switches away from an async branch. Once the old request settles the view sometimes stops responding to changes in its current dependencies. Restore reactivity without retaining obsolete subscriptions.",
    checks: checks.lateDependencyChecks,
  },
  {
    id: "nested-notify",
    category: "Reactive subscriptions",
    history: {
      repository: "pmndrs/jotai",
      path: "",
      base: "d8ed488ce2c2e67aecb853f73aab4ae34e0fa63d",
      fix: "bc273fd1044d8010b95a2df5a1e9571bb1bd735c",
      sha256:
        "eace5beba9a5d3f379f77608c6764617a83ad191ce6e96a47224dd96f67e11be",
    },
    sources: "types.d " + jotaiSources,
    tests: ["tests/vanilla/store.test.tsx"],
    changed: ["vanilla/internals"],
    editable: jotaiEdits,
    prompt:
      "During an outer write a synchronous callback writes an unchanged value and adjusts subscriptions. A derived listener can miss the outer update, even though reading the value later works. Preserve batching and avoid redundant notifications.",
    checks: checks.nestedNotifyChecks,
  },
  {
    id: "array-undo",
    category: "Patch replay",
    history: {
      repository: "immerjs/immer",
      path: "",
      base: "f64fcb954af1709f0a8342334e554aa2a0258b48",
      fix: "7f2fb744f5aaf3f03275335fbbb694c3eef19901",
      sha256:
        "6b2a64faf236b94cb8df6ad61c057600d0c0f84e66b21c8be1bd0e9e3eb105b5",
    },
    sources: immerSources,
    tests: ["__tests__/patch.js"],
    changed: ["core/proxy"],
    editable: immerEdits,
    prompt:
      "Our undo history goes out of sync when a recipe shrinks an array via length and grows it again. Fix forward and inverse patch generation, including manual drafts. Do not report unchanged elements.",
    checks: checks.arrayUndoChecks,
  },
  {
    id: "context-compose",
    category: "State transitions",
    history: {
      repository: "statelyai/xstate",
      path: "packages/core",
      base: "374005a09a2669e6c13f91e03dad7ca6a5ae39a8",
      fix: "5adbadfaaa142c9c22513475691384a6c5d0b473",
      sha256:
        "8e8cc3a0a56bcaffb6ac8e690e02159b8bb5ae180c59774273bec35dadc4517e",
    },
    sources: jsonSources,
    tests: ["test/json.test.ts"],
    changed: ["machineFromJSON"],
    editable:
      "machineFromJSON actions transitionActions stateUtils StateMachine StateNode transition",
    prompt:
      "A machine loaded from JSON loses unrelated context writes when one event performs several assignments. Preserve lifecycle and parallel updates and compose transition context with ordered actions.",
    checks: checks.contextComposeChecks,
  },
  {
    id: "shared-fetch",
    category: "Fetch coordination",
    history: {
      repository: "TanStack/query",
      path: "packages/query-core",
      base: "af0e0ef5fc04e9d232fdc3aebd24ffe528b256d7",
      fix: "b6576b388f2784839081358fa82744b0aacdeecd",
      sha256:
        "51f68538462641963d5fefabfd1a8efa9e047e0aa16863a7c16cf1cd46be6279",
    },
    sources: querySources,
    tests: ["src/__tests__/query.test.tsx"],
    changed: ["query"],
    editable: queryEdits,
    prompt:
      "When invalidation replaces an active request, some imperative callers see cancellation even though another caller receives fresh data. Keep shared callers together across repeated replacements and preserve real failures and normal cancellation.",
    checks: checks.sharedFetchChecks,
  },
];
type Upstream = Task & {
  history: (typeof incidents)[number]["history"];
  reference: () => Record<string, string>;
  checks: (typeof incidents)[number]["checks"];
};
export const upstream: Upstream[] = incidents.map(
  ({ id, category, prompt, history, editable, checks }) => {
    let snapshot: z.infer<typeof pack> | undefined;
    const load = () => {
      if (snapshot) return snapshot;
      const file = join(folder, history.sha256 + ".json");
      if (!existsSync(file))
        throw Error(
          "Missing upstream sources for " +
            id +
            ". Run node dist/cli.js prepare-upstream first.",
        );
      snapshot = verified(readFileSync(file, "utf8"), history.sha256);
      return snapshot;
    };
    return {
      id,
      category,
      history,
      prompt,
      autonomous: true,
      rubric:
        "Fix the reported symptom and preserve compatibility under the held-out scenarios.",
      allowed: editable.split(" ").map((name) => "src/" + name + ".ts"),
      get files() {
        const files = load().files;
        // Immer targets standard ES collections. Pulling in Node declarations
        // also requires disposable iterators that this package does not expose.
        if (history.repository === "immerjs/immer")
          return {
            ...files,
            "src/process.d.ts":
              "declare const process: {env: {NODE_ENV?: string}};\n",
          };
        return files;
      },
      reference: () => load().patch,
      checks,
    };
  },
);

export const upstreamPilot = upstream.slice(0, pilot.length);

export async function prepareUpstream() {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  for (const { id, history, sources, tests, changed } of incidents) {
    const file = join(folder, history.sha256 + ".json");
    if (existsSync(file)) {
      verified(readFileSync(file, "utf8"), history.sha256);
      continue;
    }
    async function read(rev: string, names: string[]) {
      const result: Record<string, string> = {};
      for (const name of names) {
        const path =
          name === "LICENSE" || !history.path
            ? name
            : history.path + "/" + name;
        const url =
          "https://raw.githubusercontent.com/" +
          history.repository +
          "/" +
          rev +
          "/" +
          path;
        const res = await fetch(url, {
          redirect: "error",
          signal: AbortSignal.timeout(30000),
        });
        if (!res.ok) throw Error("Cannot read " + url + ": " + res.status);
        result[name] = await res.text();
      }
      return result;
    }
    const files = await read(history.base, [
      ...sources.split(/\s+/).map((name) => "src/" + name + ".ts"),
      ...tests,
      "package.json",
      "LICENSE",
    ]);
    const patch = await read(
      history.fix,
      changed.map((name) => "src/" + name + ".ts"),
    );
    const raw = JSON.stringify({ files, patch });
    verified(raw, history.sha256);
    writeFileSync(file, raw, { mode: 0o600, flag: "wx" });
    console.log(id, file);
  }
}
