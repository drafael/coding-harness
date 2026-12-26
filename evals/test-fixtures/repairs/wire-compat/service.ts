import type { Contract } from "./contract.ts";
export const service: Contract = (chunks) => {
  const out: string[][] = [];
  let row: string[] = [],
    v = "",
    quote = false;
  for (const chunk of chunks)
    for (const ch of chunk) {
      if (quote) {
        v += ch;
        quote = false;
        continue;
      }
      if (ch === "\\") {
        quote = true;
        continue;
      }
      if (ch === "|" || ch === "\n") {
        row.push(v);
        v = "";
        if (ch === "\n") {
          out.push(row);
          row = [];
        }
      } else v += ch;
    }
  if (quote) v += "\\";
  if (row.length || v) out.push([...row, v]);
  return out;
};
