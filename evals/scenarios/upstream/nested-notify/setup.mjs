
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
