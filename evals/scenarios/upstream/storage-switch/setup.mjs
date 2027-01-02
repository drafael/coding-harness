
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
