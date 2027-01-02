export function validate(name: string, age: number, consent: boolean): string {
  if (name.trim()) {
    if (age < 18) {
      if (!consent) return "consent";
    }
    if (!Number.isInteger(age) || age < 0) return "age";
    return "ok";
  }
  return "name";
}