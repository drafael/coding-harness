import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Keep independent reference solutions out of the benchmark catalog and build.
const root = join(import.meta.dirname, "../test-fixtures");

export function testFixture(path: string) {
  return readFileSync(join(root, path), "utf8");
}

export function referenceRepair(id: string): Record<string, string> {
  const folder = join(root, "repairs", id);
  const sources = readdirSync(folder).filter((name) => name.endsWith(".ts"));
  return Object.fromEntries(
    sources.map((name) => [name, readFileSync(join(folder, name), "utf8")]),
  );
}
