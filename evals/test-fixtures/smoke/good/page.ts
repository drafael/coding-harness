export function page<T>(a: readonly T[], i: number, n: number) {
  if (![i, n].every((x) => Number.isSafeInteger(x) && x > 0)) throw new RangeError();
  return a.slice((i - 1) * n, i * n);
}
