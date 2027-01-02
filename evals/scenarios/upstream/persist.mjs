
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
