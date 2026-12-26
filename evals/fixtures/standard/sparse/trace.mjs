const xs = [1,,3,4], seen = [];
const result = xs.map((n,i) => {
  seen.push(i);
  if (!i) { xs[1] = 8; delete xs[2]; xs.push(9); }
  return n * 2;
});
console.log(JSON.stringify([seen, result, Object.keys(result), [...result].includes(undefined), result.indexOf(undefined)]));