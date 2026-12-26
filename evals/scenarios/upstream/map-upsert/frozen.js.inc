
const frozen = produce(new Map(), (d) => {
  d.set('a', 1);
});
const blocked = (fn) => {
  try {
    fn();
    return false;
  } catch {
    return true;
  }
};
return [
  blocked(() => frozen.getOrInsert('b', 2)),
  blocked(() => frozen.getOrInsertComputed('c', () => 3)),
  frozen.size,
];
