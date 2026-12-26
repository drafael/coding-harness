
const { store, read } = setup(
  createJSONStorage(() => ({
    getItem: () => adapter(Promise.resolve(JSON.stringify(saved(5)))),
  })),
);
await store.persist.rehydrate();
return [read(), await migrate()];
