export function validate(n: string, a: number, c: boolean) {
  if (!n.trim()) return "name";
  if (a < 18 && !c) return "consent";
  if (!Number.isInteger(a) || a < 0) return "age";
  return "ok";
}
