
function resize(length, end, manual) {
  const base = { values: [1, 2, 3, 4] };
  let patch, undo;
  const change = (d) => {
    d.values.length = length;
    d.values.length = end;
  };
  const capture = (p, u) => {
    patch = p;
    undo = u;
  };
  if (manual) {
    const draft = createDraft(base);
    change(draft);
    finishDraft(draft, capture);
  } else produce(base, change, capture);
  const replayed = applyPatches(base, patch);
  return [
    Array.from(replayed.values, (x) => (x === undefined ? 'gap' : x)),
    applyPatches(replayed, undo).values,
    patch.map((p) => p.op),
  ];
}
