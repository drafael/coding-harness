// biome-ignore lint/correctness/noUnusedImports: The inserted scenario body calls run.
import { run } from "./consumer.ts";
const value = await (async () => {
  __BODY__;
})();
console.log(
  JSON.stringify(value, (_, value) => {
    if (
      value === undefined ||
      (typeof value === "number" && !Number.isFinite(value))
    ) {
      throw Error("Invalid output");
    }
    return value;
  }),
);
