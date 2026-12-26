import { solve } from "./solution.ts";
function freeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
const inputs = JSON.parse(__INPUTS__);
const outputs = inputs.map((input) => solve(freeze(input)));
console.log(
  JSON.stringify(outputs, (_, value) => {
    if (
      value === undefined ||
      (typeof value === "number" && !Number.isFinite(value))
    ) {
      throw Error("Expected JSON values");
    }
    return value;
  }),
);
