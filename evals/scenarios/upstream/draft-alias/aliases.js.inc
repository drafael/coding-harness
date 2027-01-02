
try {
  const out = produce({ a: { v: 1 }, b: { v: 2 } }, (d) => {
    d.a.v++;
    d.b.v++;
    d.copy = { x: d.a, y: d.a, z: d.a, deep: { b: d.b } };
  });
  return [out.copy.deep.b.v, out.copy.x === out.a, snapshot('array')];
} catch (e) {
  return e.name;
}
