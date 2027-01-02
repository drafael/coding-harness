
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
