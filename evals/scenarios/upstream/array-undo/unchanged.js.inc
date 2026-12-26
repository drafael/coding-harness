
const [, p, u] = produceWithPatches([1, 2], (d) => {
  d.length = 0;
  d.push(1, 2);
});
return [p, u];
