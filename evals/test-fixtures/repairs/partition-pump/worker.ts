import type { Work } from "./contract.ts";
export const drain: Work = async (key, q, io, live) => {
  while (live() && q.length) {
    const h = q[0];
    try {
      if (!h.sent) {
        await io.send(key, h.id);
        if (!live()) return;
        h.sent = true;
      }
      await io.commit(key, h.id);
      if (!live()) return;
      q.shift();
    } catch (e) {
      if (live()) throw e;
      return;
    }
  }
};
