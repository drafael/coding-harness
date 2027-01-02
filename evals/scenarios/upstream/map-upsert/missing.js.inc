
return attempt(() => {
  const base = new Map();
  const next = produce(base, (d) => {
    d.getOrInsert('id', 3);
  });
  return [base.size, next.get('id'), next === base];
});
