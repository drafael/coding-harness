
const base = new Map([['a', { n: 1 }]]);
const next = produce(base, (d) => {
  d.get('a').n++;
});
return [base.get('a').n, next.get('a').n];
