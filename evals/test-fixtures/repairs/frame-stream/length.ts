export function width(text: string) {
  let n = 0;
  for (const s of text) {
    const cp = s.codePointAt(0)!;
    if (cp >= 0xd800 && cp <= 0xdfff) throw RangeError();
    n += cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
  }
  return n;
}
