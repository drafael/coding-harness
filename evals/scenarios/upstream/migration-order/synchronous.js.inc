
const { store, read } = setup({ getItem: () => saved(3) });
store.persist.rehydrate();
return read();
