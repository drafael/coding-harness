import type { Contract, Event } from "./contract.ts";
import { width } from "./length.ts";
export const service: Contract = () => {
  let mode = "start",
    pending = "",
    data = "",
    header = "",
    remaining = 0;
  return {
    push(chunk, final = false) {
      const out: Event[] = [];
      function emit() {
        out.push({ value: data });
        data = header = "";
        mode = "start";
      }
      const text = pending + chunk;
      pending = "";
      try {
        for (let i = 0; i < text.length && mode !== "bad";) {
          const n = text.codePointAt(i)!;
          if (i === text.length - 1 && n >= 0xd800 && n <= 0xdbff) {
            pending = text[i];
            break;
          }
          const c = String.fromCodePoint(n),
            bytes = width(c);
          i += c.length;
          if (mode === "start" && c === "#") {
            mode = "size";
            continue;
          }
          if (mode === "size") {
            if (c === ":" && header) {
              remaining = Number(header);
              mode = remaining ? "body" : "end";
            } else if (/[0-9]/.test(c) && header.length < 6 && header !== "0") header += c;
            else throw Error();
          } else if (mode === "body") {
            data += c;
            remaining -= bytes;
            if (remaining < 0) throw Error();
            if (!remaining) mode = "end";
          } else if (mode === "end") {
            if (c !== "|") throw Error();
            emit();
          } else if (mode === "escape") {
            data += c;
            mode = "legacy";
          } else if (c === "|") emit();
          else if (c.charCodeAt(0) === 92) mode = "escape";
          else {
            mode = "legacy";
            data += c;
          }
        }
      } catch {
        out.push({ error: "invalid" });
        mode = "bad";
      }
      if (final) {
        if (mode !== "bad" && (mode !== "start" || pending)) out.push({ error: "incomplete" });
        mode = "start";
        pending = data = header = "";
      }
      return out;
    },
  };
};
