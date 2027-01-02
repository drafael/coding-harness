import { asset } from "./assets.js";
import type { repair } from "./advanced.js";

// Each incident has two consumers: the application and a read-only client of
// the shared module. Fixing only the visible symptom must not satisfy both.
type Incident = Omit<Parameters<typeof repair>[0], "difficulty"> & {
  client: string;
  guide: string;
  example: string;
  expected: unknown;
};

export function incidents(): Incident[] {
  return [
    {
      id: "replica-frontier",
      category: "Migration",
      prompt:
        "Support sees fewer conflicts after the mobile sync upgrade, but restored drafts disappear and a few deleted records return. Repair reconciliation without breaking older clients.",
      contract: asset("fixtures/autonomous/replica-frontier/contract.ts"),
      client: asset("fixtures/autonomous/replica-frontier/client.ts"),
      guide: `Merge the base and pages in encounter order. Legacy device/seq is a single clock component. All components are nonnegative integers; missing means zero. Consider own keys only. A vector is before another iff no component is greater and at least one is smaller. Incomparable vectors are parallel.
Keep the maximal frontier for each exact (space,key) pair, including concurrent live and deleted siblings. Equal vectors collapse: null wins, then greatest op by JS string order. An op identifies one immutable event; duplicate delivery is normal. Later vectors can supersede tombstones.
Output groups in first-seen identity order. Within a group sort surviving siblings by ascending op. Return only Change fields; omit zero components, detach every record and clock, preserve empty strings. Keys, device names and IDs are arbitrary strings. Re-importing pages or splitting a sync into calls must not change the result.`,
      starter: asset("fixtures/autonomous/replica-frontier/service.ts"),
      helpers: {
        "vector.ts": asset("fixtures/autonomous/replica-frontier/vector.ts"),
      },
      example: asset("fixtures/autonomous/replica-frontier/public.mjs"),
      expected: ["a", "b"],
      checks: [
        {
          name: "inspector and sparse components",
          driver: asset("scenarios/autonomous/replica-frontier/inspector.js.inc"),
          expected: ["same", "after", "before", "parallel"],
        },
        {
          name: "concurrent collapse, replay and deletion priority",
          driver: asset("scenarios/autonomous/replica-frontier/collapse.js.inc"),
          expected: [
            [
              ["a", null],
              ["b", "b"],
            ],
            [
              ["a", null],
              ["b", "b"],
            ],
            [["t", "t"]],
          ],
        },
        {
          name: "old wire records and detached restart",
          driver: asset("scenarios/autonomous/replica-frontier/restart.js.inc"),
          expected: [
            [
              { space: "a:b", key: "c", clock: {}, op: "x", body: "" },
              {
                space: "a",
                key: "b:c",
                clock: { ["__proto__"]: 1 },
                op: "j",
                body: null,
              },
            ],
            true,
            true,
          ],
        },
      ],
    },
    {
      id: "partition-pump",
      category: "Async recovery",
      prompt:
        "Consumers report duplicate invoices after a checkpoint outage. A rebalance during delivery can also drop a new owner's first job. Repair the delivery pump and its shared worker.",
      contract: asset("fixtures/autonomous/partition-pump/contract.ts"),
      client: asset("fixtures/autonomous/partition-pump/client.ts"),
      guide: `put appends a new job (including duplicate IDs); flush drains that partition's live FIFO, including arrivals during I/O. Never overlap operations for one owner. Other partitions are independent. Overlapping flushes for the same owner, even inside send or commit, return the identical pending promise. After settlement a flush starts fresh, including after an empty drain.
Worker: send an unsent head, mark it sent on success, then commit. Remove it only on successful commit. On a synchronous throw or rejection stop and reject with the original reason. The next flush retries only the failed stage. No automatic retry.
revoke drops the entire old queue immediately. A new owner of that key can start even while old I/O is pending. The old worker must check live before each operation and after each await. Once stale, stop successfully even if the outstanding call failed; never update state or start another operation. Old cleanup must not release the new owner's lock.`,
      starter: asset("fixtures/autonomous/partition-pump/service.ts"),
      helpers: {
        "worker.ts": asset("fixtures/autonomous/partition-pump/worker.ts"),
      },
      example: asset("fixtures/autonomous/partition-pump/public.mjs"),
      expected: ["send", "commit", "commit"],
      checks: [
        {
          name: "persisted head and interrupted delivery",
          driver: asset("scenarios/autonomous/partition-pump/interruption.js.inc"),
          expected: [true, ["c1", "s2"], [{ id: "2", sent: false }]],
        },
        {
          name: "replacement owner survives late completion",
          driver: asset("scenarios/autonomous/partition-pump/replacement.js.inc"),
          expected: [true, ["sold", "snew", "cnew"]],
        },
        {
          name: "reentry, duplicates and independent progress",
          driver: asset("scenarios/autonomous/partition-pump/reentry.js.inc"),
          expected: [true, ["x1", "y2", "cy", "cx", "x1", "cx"]],
        },
      ],
    },
    {
      id: "seat-holds",
      category: "Transactions",
      prompt:
        "The venue's hold log looks valid but the availability view shows overlapping reservations after exchanges. Repair replay for both generations of terminals.",
      contract: asset("fixtures/autonomous/seat-holds/contract.ts"),
      client: asset("fixtures/autonomous/seat-holds/client.ts"),
      guide: `Replay nondecreasing timestamps through now (ignore future events). Expire every hold with until <= current time before processing each event and at now. A request replaces the named hold atomically. Empty ranges cancel it successfully. All other requests need until > at and valid ranges. Conflicts with other owners reject the whole request, preserving the original hold and expiry. No conflicts with oneself. Renewals replace, not extend, the expiry.
Current ranges are half-open [start,end); older terminals use inclusive endpoints. Inputs are integer seats from 0 to 10^12. Reject reversed, negative or empty half-open ranges. The preview must throw RangeError on invalid input; replay records false instead. Normalize into sorted disjoint half-open spans, coalescing overlap and adjacency for the same hold. Do not enumerate seats or mutate input. Return one boolean per processed request, then live [id,start,end] spans in ascending start order.`,
      starter: asset("fixtures/autonomous/seat-holds/service.ts"),
      helpers: {
        "ranges.ts": asset("fixtures/autonomous/seat-holds/ranges.ts"),
      },
      example: asset("fixtures/autonomous/seat-holds/public.mjs"),
      expected: { accepted: [true, false], holds: [["a", 1, 4]] },
      checks: [
        {
          name: "legacy singles, empty spans and large sparse ranges",
          driver: asset("scenarios/autonomous/seat-holds/legacy.js.inc"),
          expected: [[[0, 1000000000001]], true, true, true],
        },
        {
          name: "atomic rejected replacements and renewal at the deadline",
          driver: asset("scenarios/autonomous/seat-holds/renewal.js.inc"),
          expected: {
            accepted: [true, true, false, false, true, true, false],
            holds: [["d", 2, 8]],
          },
        },
        {
          name: "replacement order, adjacent owners and cancellation",
          driver: asset("scenarios/autonomous/seat-holds/cancellation.js.inc"),
          expected: {
            accepted: [true, true, true, true, false, false, true],
            holds: [
              ["d", 2, 4],
              ["z", 10, 15],
            ],
          },
        },
      ],
    },
    {
      id: "shard-resume",
      category: "Pagination",
      prompt:
        "The merged activity feed skips entries between pages. A few archived events appear again after resuming. Fix the reader without increasing upstream reads.",
      contract: asset("fixtures/autonomous/shard-resume/contract.ts"),
      client: asset("fixtures/autonomous/shard-resume/client.ts"),
      guide: `Each shard is strictly sorted by descending numeric time, then ascending JS string id. compare must return a negative/zero/positive number for earlier/equal/later; equality ignores payload and revision. Shards can overlap. Consume all heads with the same (time,id) together; highest revision wins. On ties a gone row wins, then lowest shard index. Suppress gone winners without counting them toward the limit.
Read returns one row and an opaque continuation, or null at EOF. Null input starts a shard. Output each shard's token after the last consumed row, not the last fetched row. Do not change caller data. Keep at most one lookahead per shard: read each (shard,token) at most once per call and refill only consumed heads. No reads after reaching the visible limit. A zero limit does no I/O. Propagate failures unchanged; do not retain partial progress across calls.`,
      starter: asset("fixtures/autonomous/shard-resume/service.ts"),
      helpers: {
        "order.ts": asset("fixtures/autonomous/shard-resume/order.ts"),
      },
      example: asset("fixtures/autonomous/shard-resume/public.mjs"),
      expected: ["a", "b"],
      checks: [
        {
          name: "cursor checkpoints and exact lookahead",
          driver: asset("scenarios/autonomous/shard-resume/lookahead.js.inc"),
          expected: [
            ["0@0", null],
            ["0:0", "1:0"],
            [8, 7],
            ["0@1", "1@0"],
            ["0:1", "1:0", "1:1"],
          ],
        },
        {
          name: "cross-shard suppression and tied revisions",
          driver: asset("scenarios/autonomous/shard-resume/suppression.js.inc"),
          expected: [
            ["new", "first"],
            ["0@2", "1@2", "2@0"],
          ],
        },
        {
          name: "binary ordering, empty pages and failed reads",
          driver: asset("scenarios/autonomous/shard-resume/ordering.js.inc"),
          expected: [{ items: [], cursors: [""] }, true, [1], -1, -1, true],
        },
      ],
    },
    {
      id: "formula-rebuild",
      category: "Incremental computation",
      prompt:
        "Totals stay stale after a sheet import. Support's full rebuild workaround causes duplicate notifications and fails on partially loaded sheets. Repair incremental updates, not the UI.",
      contract: asset("fixtures/autonomous/formula-rebuild/contract.ts"),
      client: asset("fixtures/autonomous/formula-rebuild/client.ts"),
      guide: `Each batch commits together. Last edit wins per cell, null removes a cell. An array is a formula: sum the current referenced values (including repeated references, empty sum 0). Missing inputs, cycles, and everything depending on either read as null. Recovery must work without a reset. Keep a detached copy of inputs.
Graphs map a formula to its sources. dirty returns the unique edited IDs and all transitive dependents following the UNION of old and new edges, in default JS sort order. Edited includes repeated or same-value assignments. Notify computed exactly once per dirty formula with a numeric result during apply, never for literals, invalid formulas, unrelated cells or reads. No notification order is required. Cached values outside the dirty set must remain available. Each sheet is independent.`,
      starter: asset("fixtures/autonomous/formula-rebuild/service.ts"),
      helpers: {
        "invalidate.ts": asset("fixtures/autonomous/formula-rebuild/invalidate.ts"),
      },
      example: asset("fixtures/autonomous/formula-rebuild/public.mjs"),
      expected: 6,
      checks: [
        {
          name: "alternating old and new reverse edges",
          driver: asset("scenarios/autonomous/formula-rebuild/reverse-edges.js.inc"),
          expected: ["a", "b", "c", "d", "gone"],
        },
        {
          name: "cycles, missing inputs and repair without restart",
          driver: asset("scenarios/autonomous/formula-rebuild/cycles.js.inc"),
          expected: [
            [null, null, null, []],
            [4, 4, 8, ["a", "z"]],
            [null, null, null, []],
            [0, 0, 0, ["a", "z"]],
          ],
        },
        {
          name: "rewiring, diamond fanout and notification budget",
          driver: asset("scenarios/autonomous/formula-rebuild/rewiring.js.inc"),
          expected: [6, [23, ["sum", "y"]], 23, 0, ["sum", "y"], null],
        },
      ],
    },
    {
      id: "frame-stream",
      category: "Streaming compatibility",
      prompt:
        "An importer occasionally reports a bad delimiter after an emoji. Reconnecting fixes it, but empty legacy fields then disappear. Repair the mixed streaming decoder and length accounting.",
      contract: asset("fixtures/autonomous/frame-stream/contract.ts"),
      client: asset("fixtures/autonomous/frame-stream/client.ts"),
      guide: `Input chunks are JS strings and may split anywhere, including inside a surrogate pair. Decode consecutive records immediately, retaining only unfinished data between pushes. Legacy records end at an unescaped |; a backslash quotes exactly the next character (including #, | or backslash). Empty records count. A # at the start of a record instead starts #N:payload|. N is decimal UTF-8 bytes (0 through 999999, no redundant leading zeros). Payload is literal, including delimiters and backslashes. width counts UTF-8 bytes of a complete string, throwing RangeError on unpaired surrogates. No platform encoders are supplied.
On a malformed prefix, unpaired surrogate followed by a nonmatching character, byte boundary through a scalar, or wrong terminator, emit one invalid error after any completed records. Discard the rest of that stream through final=true. A potentially valid trailing fragment at final emits one incomplete error (including a trailing high surrogate or backslash). Final always resets; no phantom record at EOF. Instances must not share buffers.`,
      starter: asset("fixtures/autonomous/frame-stream/service.ts"),
      helpers: {
        "length.ts": asset("fixtures/autonomous/frame-stream/length.ts"),
      },
      example: asset("fixtures/autonomous/frame-stream/public.mjs"),
      expected: [{ value: "🌐" }, { value: "ok" }],
      checks: [
        {
          name: "encoder byte boundaries and ill-formed text",
          driver: asset("scenarios/autonomous/frame-stream/encoding.js.inc"),
          expected: ["#10:Aé水🌐|", "#0:|", true, true, true],
        },
        {
          name: "split escapes, embedded separators and interleaving",
          driver: asset("scenarios/autonomous/frame-stream/escapes.js.inc"),
          expected: [
            [{ value: "" }],
            [{ value: "" }],
            [{ value: "a|b" }],
            [{ value: "|🌐" }, { value: "#1:x" }],
            [{ value: "\\" }],
            [],
          ],
        },
        {
          name: "poisoned streams, truncation and final reset",
          driver: asset("scenarios/autonomous/frame-stream/reset.js.inc"),
          expected: [
            [{ value: "ok" }, { error: "invalid" }],
            [],
            [{ error: "invalid" }],
            [{ error: "invalid" }],
            [{ error: "invalid" }],
            [{ error: "incomplete" }],
            [{ error: "incomplete" }],
            [{ value: "done" }],
          ],
        },
      ],
    },
    {
      id: "lease-pool",
      category: "Resource lifecycle",
      prompt:
        "The preview service leaks readers after a cancelled open. A late completion can also close a reader still leased by another tab. Repair lifecycle management without changing the public API.",
      contract: asset("fixtures/autonomous/lease-pool/contract.ts"),
      client: asset("fixtures/autonomous/lease-pool/client.ts"),
      guide: `Call open immediately on first acquire. Coalesce pending and fulfilled acquisitions by key within a pool. Each request gets its own promise and distinct handle, sharing the resource identity. Pending cancellation is immediate, idempotent, and rejects ready with Error('cancelled'). An open result is pending until handled asynchronously. After settlement cancel does nothing. Opening may throw synchronously or reject: reject remaining waiters with the original reason and allow a fresh attempt.
Abandon an opening as soon as its last waiter cancels. A new acquisition must not wait for or reuse it. Close any late successful orphan exactly once; ignore abandoned failures. The last released lease evicts and synchronously closes its resource. Evict before invoking close, which can reenter acquire. Handle release is synchronous and at most once, even on reentry. Different pools and keys are independent.`,
      starter: asset("fixtures/autonomous/lease-pool/service.ts"),
      helpers: {
        "handle.ts": asset("fixtures/autonomous/lease-pool/handle.ts"),
      },
      example: asset("fixtures/autonomous/lease-pool/public.mjs"),
      expected: ["a"],
      checks: [
        {
          name: "individual cancellation and shared ownership",
          driver: asset("scenarios/autonomous/lease-pool/cancellation.js.inc"),
          expected: ["cancelled", true, true, true, [], 2, [1, 2]],
        },
        {
          name: "orphan resolution cannot evict a successor",
          driver: asset("scenarios/autonomous/lease-pool/orphan.js.inc"),
          expected: ["cancelled", true, 2, ["old", "new"]],
        },
        {
          name: "retry and reentrant disposal",
          driver: asset("scenarios/autonomous/lease-pool/disposal.js.inc"),
          expected: [1, true, true, ["3", "4"]],
        },
      ],
    },
    {
      id: "release-train",
      category: "Deployment planning",
      prompt:
        "The rollout planner sometimes selects a cheap but disruptive deployment. On a second cluster it reports no plan even though a sequence of reversible changes worked by hand. Fix the planner and dry-run preview.",
      contract: asset("fixtures/autonomous/release-train/contract.ts"),
      client: asset("fixtures/autonomous/release-train/client.ts"),
      guide: `States are sets of arbitrary string flags. Require every need and no block in the PRE-state. Inapplicable moves return null. Otherwise drop, then add (add wins), and return a fresh sorted unique array. Never mutate. Flags can be removed and reintroduced. The finite catalog has unique IDs, nonnegative integer risk and cost, and may contain no-ops or zero-cost cycles. A move may be used repeatedly.
Goal means exact set equality, not a subset. Return null if unreachable. Rank complete plans by lowest peak risk, then total cost, then fewest moves, then lexicographically smallest sequence of IDs using JS string order element by element. Peak is the maximum single risk, not the sum. Return IDs only. Search must terminate without a fixed depth limit.`,
      starter: asset("fixtures/autonomous/release-train/service.ts"),
      helpers: {
        "transition.ts": asset("fixtures/autonomous/release-train/transition.ts"),
      },
      example: asset("fixtures/autonomous/release-train/public.mjs"),
      expected: ["safe"],
      checks: [
        {
          name: "peak threshold changes the cheapest prefix",
          driver: asset("scenarios/autonomous/release-train/peak.js.inc"),
          expected: [["quiet"], ["cheap", "finish"]],
        },
        {
          name: "collision-free state, exact goal and repeatable moves",
          driver: asset("scenarios/autonomous/release-train/exact-goal.js.inc"),
          expected: [["split", "arm", "switch", "arm"], null, []],
        },
        {
          name: "atomic preview and route ties",
          driver: asset("scenarios/autonomous/release-train/ties.js.inc"),
          expected: [["s", "u"], null, ["a", "z"], ["z2"]],
        },
      ],
    },
  ];
}
