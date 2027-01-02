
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
