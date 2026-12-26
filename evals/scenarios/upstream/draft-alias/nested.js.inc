
const base = { a: { v: 0 } };
const [value, patch, undo] = produceWithPatches(base, (d) => {
  d.a.v = 9;
});
return [applyPatches(base, patch), applyPatches(value, undo)];
