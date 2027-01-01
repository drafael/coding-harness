import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// Only the synthetic sources from this fixture are executable.
const source = readFileSync(0, "utf8");
const hash = createHash("sha256").update(source).digest("hex");
const { cap } = await import("data:text/javascript," + encodeURIComponent(source));
const results = [-20, -1, 0, 1, 2.5, 4, 5, 20].map((n) => cap(n));
// Independent replay faults: valid observations with a failed exit, or a wrong value with exit 0.
if (process.argv[2] === "replay-failure") process.exitCode = 1;
if (process.argv[2] === "replay-mismatch") results[0] = -1;
process.stdout.write(JSON.stringify({ hash, results }));
