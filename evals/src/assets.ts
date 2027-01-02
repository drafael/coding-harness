import { globSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { digest } from "./model.js";

// Materialize each suite only when selected; share the immutable definitions
// between planning, grading and reporting in the same process.
export function lazy<T extends object>(build: () => T) {
  let value: T | undefined;
  return () => (value ??= build());
}

// Read benchmark code as text, never import it into the evaluator. Both src/
// and dist/ live directly under the package root.
function readAssets(root: string) {
  const files = globSync(["fixtures/**/*", "scenarios/**/*", "executors/**/*"], {
    cwd: root,
    withFileTypes: true,
  });
  const paths = files
    .filter((file) => file.isFile())
    .map((file) => relative(root, join(file.parentPath, file.name)).split(sep).join("/"))
    .sort();
  return new Map(paths.map((path) => [path, readFileSync(join(root, path), "utf8")]));
}

const packageRoot = join(import.meta.dirname, "..");
const loaded = new Map<string, string>();
let approved: Map<string, string> | undefined;

// Reports need only the selected fixtures. Planning additionally freezes
// every runtime asset, including scripts first used after approval.
export function checkedAssetRevision() {
  const current = readAssets(process.cwd());
  const expected = approved ?? readAssets(packageRoot);
  if (
    JSON.stringify([...current]) !== JSON.stringify([...expected]) ||
    [...loaded].some(([path, text]) => current.get(path) !== text)
  )
    throw Error("Benchmark assets changed. Restart and replan before running.");
  approved = expected;
  return digest(JSON.stringify([...expected]));
}

export function asset(path: string) {
  if (approved) {
    const source = approved.get(path);
    if (source === undefined) throw Error("Missing benchmark asset: " + path);
    return source;
  }
  let source = loaded.get(path);
  if (source === undefined) {
    source = readFileSync(join(packageRoot, path), "utf8");
    loaded.set(path, source);
  }
  return source;
}

// Substitute only the original template's markers, never text inserted by an
// earlier substitution. Callers JSON-encode data and supply trusted code only.
export function script(path: string, parts: Record<string, string>) {
  return asset(path).replace(/__([A-Z_]+)__/g, (_, key: string) => {
    const value = parts[key];
    if (value === undefined) throw Error(`Missing ${key} in ${path}`);
    return value;
  });
}
