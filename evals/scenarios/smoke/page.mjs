import { page } from "./page.ts";
const list = Object.freeze([1, 2, 3, 4, 5]);
const cases = [
  [0, 2],
  [-1, 1],
  [1, 0],
  [1, 1.2],
  [Infinity, 2],
  [2, NaN],
  [2 ** 53, 2],
  [1, 2 ** 53],
  [1.1, 1],
];
const invalid = cases.map((args) => {
  try {
    page(list, ...args);
    return false;
  } catch (error) {
    return error instanceof RangeError;
  }
});
console.log(
  JSON.stringify([
    page(list, 1, 2),
    page(list, 2, 2),
    page(list, 3, 2),
    page(list, 4, 2),
    page([], 1, 1),
    page(list, 1, 50) !== list,
    invalid,
  ]),
);
