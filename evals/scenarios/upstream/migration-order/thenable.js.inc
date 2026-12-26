
const { store, read } = setup({
  getItem: () => adapter(Promise.resolve(saved(4))),
});
await store.persist.rehydrate();
return read();
