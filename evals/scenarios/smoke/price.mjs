import { total } from "./price.ts";
console.log(
  JSON.stringify([total(__CENTS__, __QUANTITY__), total(19, 3), total(9, 1)]),
);
