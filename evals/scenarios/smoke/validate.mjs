import { validate } from "./validate.ts";
const results = [];
for (const name of [" ", "Joe"]) {
  for (const age of [-1, 0, 17, 17.1, 18, 20.5, NaN, Infinity]) {
    for (const consent of [false, true])
      results.push(validate(name, age, consent));
  }
}
console.log(JSON.stringify(results));
