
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
