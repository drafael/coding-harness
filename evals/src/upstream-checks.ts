// Cases below are independent public-API replays, not upstream build scripts.
function replay(
  setup: string,
  name: string,
  body: string,
  expected: unknown,
  entry = "index",
) {
  // Match query-core's extensionless imports and XState's production condition.
  const driver = `import {registerHooks} from 'node:module';
registerHooks({resolve(spec,ctx,next){
  if(spec==='#is-development') return next('./false.js',ctx);
  return next(spec.startsWith('.')&&!spec.endsWith('.js')?spec+'.js':spec,ctx);
}});
const lib=await import('./${entry}.js');
${setup}
const output=await (async()=>{${body}})();
console.log(JSON.stringify(output));`;
  return { name, driver, expected };
}

// TanStack/query #12683: count actual live callbacks without wall-clock sleeps.
const gc = `
const { QueryClient, QueryObserver, MutationObserver, timeoutManager } = lib;
const active = new Map();
let handle = 0;
timeoutManager.setTimeoutProvider({
  setTimeout(fn, ms) {
    active.set(++handle, { fn, ms });
    return handle;
  },
  clearTimeout(id) {
    active.delete(id);
  },
  setInterval,
  clearInterval,
});
const client = new QueryClient({
  defaultOptions: { queries: { gcTime: 500 }, mutations: { gcTime: 500 } },
});
const cache = client.getMutationCache(),
  queryKey = ['record'];
const pending = ({ signal }) =>
  new Promise((_, reject) =>
    signal.addEventListener('abort', () => reject(signal.reason)),
  );
`;
export const gcChecks = [
  replay(
    gc,
    "outstanding timers after mutation cache removal",
    `
const first = cache.build(client, {});
cache.build(client, {});
const initial = active.size;
cache.remove(first);
const remaining = active.size;
client.clear();
return [initial, remaining, active.size, cache.getAll().length];
`,
    [2, 1, 0, 0],
  ),
  replay(
    gc,
    "ordinary query and mutation expiry",
    `
client.setQueryData(queryKey, 7);
cache.build(client, {});
const scheduled = Array.from(active.values());
for (const timer of scheduled) timer.fn();
return [
  scheduled.map((t) => t.ms),
  cache.getAll().length,
  client.getQueryCache().getAll().length,
];
`,
    [[500, 500], 0, 0],
  ),
  replay(
    gc,
    "replacement identity and unsubscribe during cancellation",
    `
const old = client.query({ queryKey, queryFn: pending });
client.clear();
client.setQueryData(queryKey, 'new');
const cancelled = await old.then(
  () => false,
  (e) => e.message === 'CancelledError',
);
const result = [cancelled, client.getQueryData(queryKey), active.size];
client.clear();
const observer = new QueryObserver(client, {
  queryKey,
  queryFn: ({ signal }) => {
    signal.addEventListener('abort', () => stop());
    return pending({ signal });
  },
});
const stop = observer.subscribe(() => {});
const query = observer.getCurrentQuery();
client.clear();
result.push(active.size);
await query.cancel();
return [...result, active.size];
`,
    [true, "new", 1, 0, 0],
  ),
  replay(
    gc,
    "detached observers and running mutations",
    `
const gate = Promise.withResolvers(),
  started = Promise.withResolvers();
const mutation = new MutationObserver(client, {
  mutationFn: () => {
    started.resolve();
    return gate.promise;
  },
});
const done = mutation.mutate();
await started.promise;
client.setQueryData(queryKey, 42);
const observer = new QueryObserver(client, { queryKey, staleTime: Infinity });
const stop = observer.subscribe(() => {});
client.clear();
stop();
mutation.reset();
const detached = active.size;
gate.resolve('finished');
return [detached, await done, active.size];
`,
    [0, "finished", 0],
  ),
];

// TanStack/query #12481: control the producer independently of the consumer.
const stream = `
const { QueryClient, QueryObserver, experimental_streamedQuery: streamed } = lib;
const client = new QueryClient(),
  queryKey = ['messages'];
const tick = () => new Promise((resolve) => setImmediate(resolve));
const data = () => client.getQueryData(queryKey);
const cancel = () => client.cancelQueries({ queryKey });
const gate = Promise.withResolvers();
let starts = 0;
const producer = async function* () {
  starts++;
  yield 1;
  await gate.promise;
  yield 2;
};
function observe(queryFn, options = {}) {
  const observer = new QueryObserver(client, { queryKey, queryFn, ...options });
  return { observer, stop: observer.subscribe(() => {}) };
}
`;
export const streamChecks = [
  replay(
    stream,
    "cancel a producer that ignores the signal",
    `
const { stop } = observe(streamed({ streamFn: producer }));
await tick();
const first = data();
await cancel();
gate.resolve();
await tick();
stop();
return [first, data()];
`,
    [[1], [1]],
  ),
  replay(
    stream,
    "custom reducer and lazy application signal",
    `
let reads = 0;
gate.resolve();
const fn = streamed({
  streamFn: producer,
  initialValue: 5,
  reducer: (a, b) => a + b,
});
const value = await fn({
  client,
  queryKey,
  get signal() {
    reads++;
    return new AbortController().signal;
  },
});
return [value, data(), reads];
`,
    [8, 8, 0],
  ),
  replay(
    stream,
    "deferred persister and same-key replacement",
    `
client.setQueryData(queryKey, [7]);
const { stop } = observe(streamed({ streamFn: producer }), {
  persister: async (fn, ctx) => {
    await gate.promise;
    return fn({ ...ctx });
  },
});
await cancel();
client.setQueryData(queryKey, [9]);
gate.resolve();
await tick();
stop();
const deferred = [starts, data()];
client.clear();
// A suspended producer resumes after a different fetch has already won.
const old = Promise.withResolvers();
const run = observe(
  streamed({
    streamFn: async function* () {
      yield 6;
      await old.promise;
      yield 7;
    },
  }),
);
await tick();
run.observer.setOptions({ queryKey, queryFn: () => [10] });
await run.observer.refetch();
old.resolve();
await tick();
run.stop();
return [...deferred, data()];
`,
    [0, [9], [10]],
  ),
  replay(
    stream,
    "replace mode, queued chunk and ordinary unsubscribe",
    `
const results = [];
for (const mode of ['replace', 'append', 'unsubscribe']) {
  const wait = Promise.withResolvers();
  client.setQueryData(queryKey, [8]);
  const { stop } = observe(
    streamed({
      refetchMode: mode === 'unsubscribe' ? 'append' : mode,
      streamFn: async function* () {
        yield 3;
        await wait.promise;
        yield 4;
      },
    }),
  );
  await tick();
  wait.resolve();
  if (mode === 'unsubscribe') stop();
  else await cancel();
  await tick();
  results.push(data());
  stop();
  client.clear();
}
return results;
`,
    [[8], [8, 3], [8, 3, 4]],
  ),
];

// statelyai/xstate #6051: inspect active nodes as well as observable actions.
const parallel = `
const { createActor, createMachine } = lib;
function step(mode) {
  const events = [];
  const target = mode === 'nested' ? '#m.P.inner.B' : '#m.P.B';
  const B =
    mode === 'reenter'
      ? {
          on: {
            GO: (_, enq) => {
              enq(() => events.push('region'));
              return { target, reenter: true };
            },
          },
        }
      : {};
  const A = {
    initial: 'one',
    states: {
      one: { on: { GO: { target: mode === 'local' ? 'two' : '#m.end' } } },
      two: {},
    },
  };
  const states =
    mode === 'nested'
      ? { inner: { type: 'parallel', states: { B, C: {} } }, A }
      : mode === 'reenter'
        ? { C: {}, B }
        : mode === 'reversed'
          ? { B, A }
          : { A, B };
  const machine = createMachine({
    id: 'm',
    initial: 'P',
    states: {
      P: {
        type: 'parallel',
        states,
        on: {
          GO: (_, enq) => {
            enq(() => events.push('parent'));
            if (mode !== 'targetless') return { target };
          },
        },
      },
      end: {},
    },
  });
  const actor = createActor(machine).start();
  actor.send({ type: 'GO' });
  const snapshot = actor.getSnapshot();
  actor.stop();
  return [snapshot.nodes.map((n) => n.id).sort(), events];
}
`;
const exited = [["m", "m.end"], []];
export const parallelChecks = [
  replay(
    parallel,
    "exit while targeting an active atomic region",
    `
return step('exit');
`,
    exited,
  ),
  replay(
    parallel,
    "compatible sibling and targetless actions",
    `
return [step('local'), step('targetless')];
`,
    [
      [["m", "m.P", "m.P.A", "m.P.A.two", "m.P.B"], ["parent"]],
      [["m", "m.end"], ["parent"]],
    ],
  ),
  replay(
    parallel,
    "reversed declaration order and nested parallel regions",
    `
return [step('reversed'), step('nested')];
`,
    [exited, exited],
  ),
  replay(
    parallel,
    "explicit reentry versus a non-reentering leaf self-target",
    `
const events = [];
const machine = createMachine({
  id: 'm',
  initial: 'P',
  states: {
    P: {
      type: 'parallel',
      states: {
        A: {
          initial: 'one',
          states: {
            one: {
              on: {
                GO: (_, enq) => {
                  enq(() => events.push('leaf'));
                  return { target: 'one' };
                },
              },
            },
          },
        },
        B: { on: { GO: { target: '#m.end' } } },
      },
    },
    end: {},
  },
});
const actor = createActor(machine).start();
actor.send({ type: 'GO' });
const value = actor.getSnapshot().value;
actor.stop();
return [step('reenter'), value, events];
`,
    [[["m", "m.P", "m.P.B", "m.P.C"], ["region"]], "end", ["leaf"]],
  ),
];

// TanStack/query #12489. Let the previous producer finish after its replacement.
const shared = `
const { QueryClient, QueryObserver } = lib;
async function replace(times, callers, fail = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const gates = [],
    key = ['item'];
  const queryFn = () => {
    const gate = Promise.withResolvers();
    gates.push(gate);
    return gate.promise;
  };
  client.setQueryData(key, 'seed');
  const observer = new QueryObserver(client, {
    queryKey: key,
    queryFn,
    staleTime: Infinity,
  });
  const stop = observer.subscribe(() => {});
  const pending = Array.from({ length: callers }, () =>
    client.query({ queryKey: key, queryFn }).catch((e) => e.message),
  );
  for (let n = 0; n < times; n++) {
    void client.invalidateQueries({ queryKey: key });
    await new Promise((resolve) => setImmediate(resolve));
  }
  if (fail) gates.at(-1).reject(Error('offline'));
  else gates.at(-1).resolve('fresh');
  for (const g of gates.slice(0, -1)) g.resolve('obsolete');
  const results = await Promise.all(pending);
  stop();
  return [results, gates.length, client.getQueryData(key)];
}
`;
export const sharedFetchChecks = [
  replay(
    shared,
    "two callers joined before a replacement",
    `return replace(1,2)`,
    [["fresh", "fresh"], 2, "fresh"],
  ),
  replay(
    shared,
    "coalesce normal successes and failures",
    `
return [await replace(0, 2), await replace(0, 2, true)];
`,
    [
      [["fresh", "fresh"], 1, "fresh"],
      [["offline", "offline"], 1, "seed"],
    ],
  ),
  replay(shared, "three successive invalidations", `return replace(3,3)`, [
    ["fresh", "fresh", "fresh"],
    4,
    "fresh",
  ]),
  replay(
    shared,
    "propagate the final error to all waiters",
    `return replace(2,2,true)`,
    [["offline", "offline"], 3, "seed"],
  ),
];

// XState #5967. No expression interpreter is needed for the assignments.
const context = `
const { machineFromJSON, createActor } = lib;
const assign = (context) => ({ type: '@xstate.assign', context });
function run(spec) {
  const actor = createActor(
    machineFromJSON({ context: { a: 0, b: 0 }, ...spec }),
  ).start();
  actor.send({ type: 'GO' });
  const value = actor.getSnapshot().context;
  actor.stop();
  return value;
}
function sequence(actions, extra = {}) {
  return run({
    initial: 'start',
    states: {
      start: {
        exit: [assign({ a: 1 })],
        on: { GO: { target: 'finish', actions, ...extra } },
      },
      finish: {},
    },
  });
}
`;
export const contextComposeChecks = [
  replay(
    context,
    "preserve exit updates across a transition",
    `return sequence([assign({b:2})])`,
    { a: 1, b: 2 },
  ),
  replay(
    context,
    "later writes override earlier ones",
    `return sequence([assign({a:2}),assign({a:3})])`,
    { a: 3, b: 0 },
  ),
  replay(
    context,
    "parallel regions assign independent fields",
    `
return run({
  type: 'parallel',
  states: {
    left: { on: { GO: { actions: [assign({ a: 4 })] } } },
    right: { on: { GO: { actions: [assign({ b: 5 })] } } },
  },
});
`,
    { a: 4, b: 5 },
  ),
  replay(
    context,
    "explicit context and named actions preserve independent writes",
    `
return run({
  actions: { named: assign({ b: 4 }) },
  initial: 'ready',
  states: {
    ready: {
      exit: [assign({ a: 7 })],
      on: {
        GO: {
          target: 'done',
          context: { c: 5, b: 2 },
          actions: [assign({ d: 6 }), { type: 'named' }],
        },
      },
    },
    done: {},
  },
});
`,
    { a: 7, b: 4, c: 5, d: 6 },
  ),
];

// pmndrs/zustand #3615 and #3583. The storage object stays in memory.
const persist = `
const { createStore } = lib;
const { persist, createJSONStorage } = await import('./middleware/persist.js');
const saved = (n, version = 1) => ({ state: { n }, version });
function setup(storage, migrate) {
  const events = [];
  const store = createStore(
    persist(() => ({ n: 0 }), {
      name: 'first',
      version: 1,
      storage,
      migrate,
      skipHydration: true,
      onRehydrateStorage: () => (state, error) =>
        events.push(error?.message ?? state.n),
    }),
  );
  store.persist.onFinishHydration((state) => events.push('done:' + state.n));
  return {
    store,
    events,
    read: () => [store.getState().n, store.persist.hasHydrated(), events.slice()],
  };
}
`;
const switching =
  persist +
  `
async function change(update, phase) {
  const gate = Promise.withResolvers();
  let calls = 0,
    writes = 0;
  const storage = {
    getItem: () =>
      calls++ ? saved(3) : phase === 'read' ? gate.promise : saved(1, 0),
    setItem: () => {
      writes++;
    },
  };
  const next = { ...storage, getItem: () => saved(3) };
  const { store, read } = setup(storage, () => gate.promise);
  const pending = store.persist.rehydrate();
  store.persist.setOptions(
    update === 'storage'
      ? { storage: next }
      : update === 'same'
        ? { storage, name: 'first' }
        : update === 'other'
          ? { version: 1 }
          : { name: 'next' },
  );
  gate.resolve(phase === 'read' ? saved(2) : { n: 2 });
  await pending;
  const before = read();
  await store.persist.rehydrate();
  return [before, writes, read()];
}
`;
const switched = [[0, false, []], 0, [3, true, [3, "done:3"]]];
const kept = [
  [2, true, [2, "done:2"]],
  0,
  [3, true, [2, "done:2", 3, "done:3"]],
];
export const storageSwitchChecks = [
  replay(
    switching,
    "rename while a read is pending",
    `return change('key','read')`,
    switched,
    "vanilla",
  ),
  replay(
    switching,
    "unchanged targets and unrelated options",
    `
return [await change('same', 'read'), await change('other', 'read')];
`,
    [kept, kept],
    "vanilla",
  ),
  replay(
    switching,
    "provider replacement under the same key",
    `return change('storage','read')`,
    switched,
    "vanilla",
  ),
  replay(
    switching,
    "migration cannot write or notify after a switch",
    `
return [await change('storage', 'migration'), await change('key', 'migration')];
`,
    [switched, switched],
    "vanilla",
  ),
];
const migration =
  persist +
  `
// An implementation that ignores this thenable must fail the observation,
// not crash the runner via an unhandled rejection.
const adapter = (p) => {
  p.catch(() => {});
  return { then: (ok, bad) => p.then(ok, bad) };
};
async function migrate(failure) {
  const writes = [];
  const storage = {
    getItem: () => saved(1, 0),
    setItem: (k, v) => {
      writes.push(v.state.n);
      return adapter(
        Promise.resolve().then(() => {
          if (failure === 'write') throw Error('write');
        }),
      );
    },
  };
  const { store, read } = setup(storage, () =>
    adapter(
      Promise.resolve().then(() => {
        if (failure === 'migrate') throw Error('migrate');
        return { n: 7 };
      }),
    ),
  );
  await store.persist.rehydrate();
  return [writes, read()];
}
`;
export const migrationOrderChecks = [
  replay(
    migration,
    "read a custom thenable",
    `
const { store, read } = setup({
  getItem: () => adapter(Promise.resolve(saved(4))),
});
await store.persist.rehydrate();
return read();
`,
    [4, true, [4, "done:4"]],
    "vanilla",
  ),
  replay(
    migration,
    "synchronous storage is applied immediately",
    `
const { store, read } = setup({ getItem: () => saved(3) });
store.persist.rehydrate();
return read();
`,
    [3, true, [3, "done:3"]],
    "vanilla",
  ),
  replay(
    migration,
    "JSON adapter and migrated data",
    `
const { store, read } = setup(
  createJSONStorage(() => ({
    getItem: () => adapter(Promise.resolve(JSON.stringify(saved(5)))),
  })),
);
await store.persist.rehydrate();
return [read(), await migrate()];
`,
    [
      [5, true, [5, "done:5"]],
      [[7], [7, true, [7, "done:7"]]],
    ],
    "vanilla",
  ),
  replay(
    migration,
    "migration and write rejection ordering",
    `
return [await migrate('migrate'), await migrate('write')];
`,
    [
      [[], [0, false, ["migrate"]]],
      [[7], [7, false, ["write"]]],
    ],
    "vanilla",
  ),
];

// pmndrs/jotai #3391 and #3354. Drive promise settlement and reentrant writes explicitly.
const late = `
const { atom, createStore } = lib;
async function settle(mode) {
  const store = createStore(),
    count = atom(0),
    branch = atom(false),
    gate = Promise.withResolvers();
  const slow = atom(() => gate.promise);
  const derived = atom((get) => (get(branch) ? get(slow) : get(count)));
  const view = mode === 'chain' ? atom((get) => get(derived)) : derived;
  let calls = 0;
  const stop = store.sub(view, () => calls++);
  store.set(branch, true);
  if (mode !== 'current') store.set(branch, false);
  if (mode === 'reject') gate.reject(Error('stale'));
  else gate.resolve('done');
  await gate.promise.catch(() => {});
  await Promise.resolve();
  calls = 0;
  store.set(count, 5);
  const value = await store.get(view);
  stop();
  return [value, calls];
}
`;
export const lateDependencyChecks = [
  replay(
    late,
    "stale resolution must preserve a newer read",
    `return settle('success')`,
    [5, 1],
    "vanilla",
  ),
  replay(
    late,
    "settled current branch releases old inputs",
    `return settle('current')`,
    ["done", 0],
    "vanilla",
  ),
  replay(
    late,
    "stale rejection must not detach the listener",
    `return settle('reject')`,
    [5, 1],
    "vanilla",
  ),
  replay(
    late,
    "transitive subscriptions after switching",
    `return settle('chain')`,
    [5, 1],
    "vanilla",
  ),
];
const nested = `
const { atom, createStore } = lib;
function write(mode) {
  const store = createStore(),
    count = atom(0),
    other = atom(1);
  const view = atom((get) => get(count) % 2);
  const updates = [];
  const stop = store.sub(view, () => updates.push(store.get(view)));
  const detach = store.sub(other, () => {});
  const command = atom(null, (_get, set) => {
    set(count, 1);
    if (mode === 'batch') set(count, 2);
    store.set(other, 1);
    if (mode === 'off' || mode === 'both') detach();
    if (mode !== 'off') store.sub(other, () => {})();
  });
  store.set(command);
  const first = store.get(view);
  store.set(count, 4);
  stop();
  return [first, updates];
}
`;
export const nestedNotifyChecks = [
  replay(
    nested,
    "subscribe during a pending derived update",
    `return write('on')`,
    [1, [1, 0]],
    "vanilla",
  ),
  replay(
    nested,
    "no change to the derived value",
    `return write('batch')`,
    [0, []],
    "vanilla",
  ),
  replay(
    nested,
    "unsubscribe without a replacement",
    `return write('off')`,
    [1, [1, 0]],
    "vanilla",
  ),
  replay(
    nested,
    "detach then attach in the same write",
    `return write('both')`,
    [1, [1, 0]],
    "vanilla",
  ),
];

// immerjs/immer #1359, #1356 and #1348. Verify the replay, not just the produced value.
const drafts = `
const {
  produceWithPatches,
  produce,
  applyPatches,
  createDraft,
  finishDraft,
  enablePatches,
  enableMapSet,
} = lib;
enablePatches();
enableMapSet();
`;
const alias =
  drafts +
  `
function snapshot(kind) {
  const base = { item: { n: 1 } };
  const [value, patch, undo] = produceWithPatches(base, (d) => {
    d.copy =
      kind === 'map'
        ? new Map([['n', d.item]])
        : kind === 'set'
          ? new Set([d.item])
          : kind === 'array'
            ? [d.item]
            : { alias: d.item };
    d.item.n = 2;
  });
  const restored = applyPatches(value, undo);
  return [
    value.item.n,
    applyPatches(base, patch).item.n,
    restored.item.n,
    'copy' in restored,
  ];
}
`;
const roundTrip = [2, 2, 1, false];
export const draftAliasChecks = [
  replay(
    alias,
    "edit a child reachable from a new object",
    `return snapshot('object')`,
    roundTrip,
    "immer",
  ),
  replay(
    alias,
    "ordinary nested updates",
    `
const base = { a: { v: 0 } };
const [value, patch, undo] = produceWithPatches(base, (d) => {
  d.a.v = 9;
});
return [applyPatches(base, patch), applyPatches(value, undo)];
`,
    [{ a: { v: 9 } }, { a: { v: 0 } }],
    "immer",
  ),
  replay(
    alias,
    "new map and set references",
    `return [snapshot('map'),snapshot('set')]`,
    [roundTrip, roundTrip],
    "immer",
  ),
  replay(
    alias,
    "repeated aliases cannot strand a second draft",
    `
try {
  const out = produce({ a: { v: 1 }, b: { v: 2 } }, (d) => {
    d.a.v++;
    d.b.v++;
    d.copy = { x: d.a, y: d.a, z: d.a, deep: { b: d.b } };
  });
  return [out.copy.deep.b.v, out.copy.x === out.a, snapshot('array')];
} catch (e) {
  return e.name;
}
`,
    [3, true, roundTrip],
    "immer",
  ),
];
const truncate =
  drafts +
  `
function resize(length, end, manual) {
  const base = { values: [1, 2, 3, 4] };
  let patch, undo;
  const change = (d) => {
    d.values.length = length;
    d.values.length = end;
  };
  const capture = (p, u) => {
    patch = p;
    undo = u;
  };
  if (manual) {
    const draft = createDraft(base);
    change(draft);
    finishDraft(draft, capture);
  } else produce(base, change, capture);
  const replayed = applyPatches(base, patch);
  return [
    Array.from(replayed.values, (x) => (x === undefined ? 'gap' : x)),
    applyPatches(replayed, undo).values,
    patch.map((p) => p.op),
  ];
}
`;
export const arrayUndoChecks = [
  replay(
    truncate,
    "truncate one element and grow again",
    `return resize(3,4,false)`,
    [[1, 2, 3, "gap"], [1, 2, 3, 4], ["replace"]],
    "immer",
  ),
  replay(
    truncate,
    "unchanged values do not need patches",
    `
const [, p, u] = produceWithPatches([1, 2], (d) => {
  d.length = 0;
  d.push(1, 2);
});
return [p, u];
`,
    [[], []],
    "immer",
  ),
  replay(
    truncate,
    "drop a range and grow partway",
    `return resize(1,3,false)`,
    [
      [1, "gap", "gap"],
      [1, 2, 3, 4],
      ["replace", "replace", "remove"],
    ],
    "immer",
  ),
  replay(
    truncate,
    "manual draft with several dropped elements",
    `return resize(0,4,true)`,
    [["gap", "gap", "gap", "gap"], [1, 2, 3, 4], Array(4).fill("replace")],
    "immer",
  ),
];
const maps =
  drafts +
  `
const attempt = (fn) => {
  try {
    return fn();
  } catch (e) {
    return e.name;
  }
};
`;
export const mapUpsertChecks = [
  replay(
    maps,
    "insert a missing key into a draft",
    `
return attempt(() => {
  const base = new Map();
  const next = produce(base, (d) => {
    d.getOrInsert('id', 3);
  });
  return [base.size, next.get('id'), next === base];
});
`,
    [0, 3, false],
    "immer",
  ),
  replay(
    maps,
    "read inherited object values through normal get",
    `
const base = new Map([['a', { n: 1 }]]);
const next = produce(base, (d) => {
  d.get('a').n++;
});
return [base.get('a').n, next.get('a').n];
`,
    [1, 2],
    "immer",
  ),
  replay(
    maps,
    "computed insert, reentrant write and existing draft",
    `
return attempt(() => {
  let calls = 0;
  const base = new Map([['item', { n: 0 }]]);
  const next = produce(base, (d) => {
    d.getOrInsert('item', {}).n++;
    d.getOrInsertComputed(-0, (k) => {
      calls++;
      d.set(k, 4);
      return Object.is(k, 0) ? 5 : 6;
    });
    d.getOrInsertComputed(0, () => ++calls);
  });
  return [next.get('item').n, base.get('item').n, next.get(0), calls];
});
`,
    [1, 0, 5, 1],
    "immer",
  ),
  replay(
    maps,
    "frozen result rejects both insertion methods",
    `
const frozen = produce(new Map(), (d) => {
  d.set('a', 1);
});
const blocked = (fn) => {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
};
return [
  blocked(() => frozen.getOrInsert('b', 2)),
  blocked(() => frozen.getOrInsertComputed('c', () => 3)),
  frozen.size,
];
`,
    [true, true, 1],
    "immer",
  ),
];
