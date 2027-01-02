
return attempt(() => {
  let calls = 0;
  const base = new Map([['item', { n: 0 }]]);
  const next = produce(base, (d) => {
    d.getOrInsert('item', {}).n++;
    d.getOrInsertComputed(-0, (k) => {
      calls++;
      d.set(k, 4);
      return Object.is(k, 0) ? 5 : 6;
    });
    d.getOrInsertComputed(0, () => ++calls);
  });
  return [next.get('item').n, base.get('item').n, next.get(0), calls];
});
