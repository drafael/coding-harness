import { asset, lazy } from "./assets.js";
import { repair } from "./advanced.js";
import { incidents } from "./incidents.js";

// Only the repository and the public reproduction are visible during the run.
// The trusted grader also runs that reproduction on the final tree.
function repository(
  spec: Omit<Parameters<typeof repair>[0], "difficulty">,
  readme: string,
  reproduction: string,
  expected: unknown,
) {
  const task = repair({ ...spec, difficulty: "Expert" });
  task.files["README.md"] = readme;
  task.files["public.mjs"] = reproduction;
  task.checks.unshift({
    name: "public reproduction",
    role: "reproduction",
    driver: asset("scenarios/autonomous/reproduce.js.inc"),
    expected,
  });
  return { ...task, autonomous: true };
}

// Keep the first calibration revision available to replay saved evidence.
export const pilotTasks = lazy(() => [
  repository(
    {
      id: "mirror-replay",
      category: "Migration",
      prompt:
        "After a rolling upgrade, our offline mirror resurrects deleted documents and sometimes loses another tenant's edits. Repair the snapshot importer and merge logic. Follow the migration contract in the repository.",
      contract: asset("fixtures/autonomous/mirror-replay/contract.ts"),
      starter: asset("fixtures/autonomous/mirror-replay/service.ts"),
      helpers: {
        "legacy.ts": asset("fixtures/autonomous/mirror-replay/legacy.ts"),
      },
      checks: [
        {
          name: "mixed batch ties and replay",
          driver: asset("scenarios/autonomous/mirror-replay/replay.js.inc"),
          expected: [null, null, "last"].map((value, i) => [
            { tenant: "A", id: "z", revision: i === 2 ? 6 : 5, value },
          ]),
        },
        {
          name: "collision-free keys and first-seen order",
          driver: asset("scenarios/autonomous/mirror-replay/collisions.js.inc"),
          expected: [
            ["a:b", "c", "5"],
            ["a", "b:c", "4"],
            ["__proto__", "c", "3"],
            ["a", "x", ""],
          ].map(([tenant, id, value]) => ({ tenant, id, revision: 0, value })),
        },
        {
          name: "snapshot isolation and revision ordering",
          driver: asset("scenarios/autonomous/mirror-replay/isolation.js.inc"),
          expected: [["old", "new"], true, true, []],
        },
      ],
    },
    `A snapshot uses current Entry records, including tombstones. Fold snapshot then batches in encounter order. Either wire format may occur in each batch. Legacy owner/key/seq map to tenant/id/revision; omitted text means delete. Empty text is valid. Return only current fields.
Identity is the exact pair of arbitrary strings (tenant,id). Compare integer revisions numerically: greatest wins. At equal revision a tombstone (null) wins in either order, otherwise last write wins. Retain tombstones until a newer write. Emit one fresh record per identity in first encounter order. Never mutate inputs or share records with them. Replaying a batch must preserve the snapshot.`,
    asset("fixtures/autonomous/mirror-replay/public.mjs"),
    [
      { tenant: "w", id: "1", revision: 4, value: null },
      { tenant: "e", id: "1", revision: 0, value: "" },
    ],
  ),
  repository(
    {
      id: "outbox-drain",
      category: "Async recovery",
      prompt:
        "A delivery failure loses queued jobs. Under load we also see duplicate sends and stalled tenants. Fix the outbox implementation. Keep its documented retry and ordering guarantees.",
      contract: asset("fixtures/autonomous/outbox-drain/contract.ts"),
      starter: asset("fixtures/autonomous/outbox-drain/service.ts"),
      helpers: {
        "drain.ts": asset("fixtures/autonomous/outbox-drain/drain.ts"),
      },
      checks: [
        {
          name: "reentrant delivery and live FIFO",
          driver: asset("scenarios/autonomous/outbox-drain/reentry.js.inc"),
          expected: [true, ["first", "", "added"], ["first", "", "added"]],
        },
        {
          name: "overlap, isolation and backpressure",
          driver: asset("scenarios/autonomous/outbox-drain/overlap.js.inc"),
          expected: [true, ["x1", "y4", "other5"], ["x1", "y4", "other5", "x2", "x3"]],
        },
        {
          name: "synchronous throw, repeated jobs and empty reuse",
          driver: asset("scenarios/autonomous/outbox-drain/retries.js.inc"),
          expected: [true, 2, true, ["a", "b", "b", "b"]],
        },
      ],
    },
    `push appends without starting delivery. A flush drains one tenant's live queue in FIFO order, one send at a time. Job strings may be empty or repeated. Include jobs added during a send. No concurrent sends for that tenant, even from inside send: overlapping flush calls must return the identical pending Promise. Other tenants and outboxes can progress independently.
A send may throw or reject. Reject the flush with the original reason. Stop at the failed job and keep it and all later jobs for the next explicit flush. Never resend acknowledged jobs. After success or failure the next flush starts fresh. Empty flush resolves.`,
    asset("fixtures/autonomous/outbox-drain/public.mjs"),
    ["a", "a", "b"],
  ),
]);

export const autonomousTasks = lazy(() =>
  incidents().map(({ client, guide, example, expected, ...spec }) => {
    const task = repository(
      { ...spec, checks: [...spec.checks] },
      "The application imports service.ts through consumer.ts. The other production caller is client.ts. Preserve both APIs. See operations.md for the compatibility and failure rules. public.mjs reproduces the support ticket, not the full contract.",
      example,
      expected,
    );
    task.files["client.ts"] = client;
    task.files["operations.md"] = guide;
    return task;
  }),
);
