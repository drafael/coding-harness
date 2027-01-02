import type { Scenario } from "./cases.js";
import { asset, script, lazy } from "./assets.js";

// Cases below are independent public-API replays, not upstream build scripts.
function replay(
  role: Scenario["role"],
  setup: string,
  name: string,
  body: string,
  expected: unknown,
  entry = "index",
) {
  // Match query-core's extensionless imports and XState's production condition.
  const driver = script("scenarios/upstream/replay.mjs", {
    ENTRY: entry,
    SETUP: setup,
    BODY: body,
  });
  return { name, driver, expected, role };
}

// TanStack/query #12683: count actual live callbacks without wall-clock sleeps.
export const upstreamChecks = lazy(() => {
  const gc = asset("scenarios/upstream/query-gc/setup.mjs");
  const gcChecks = [
    replay(
      "reproduction",
      gc,
      "outstanding timers after mutation cache removal",
      asset("scenarios/upstream/query-gc/removal.js.inc"),
      [2, 1, 0, 0],
    ),
    replay(
      "compatibility",
      gc,
      "ordinary query and mutation expiry",
      asset("scenarios/upstream/query-gc/expiry.js.inc"),
      [[500, 500], 0, 0],
    ),
    replay(
      "hidden",
      gc,
      "replacement identity and unsubscribe during cancellation",
      asset("scenarios/upstream/query-gc/replacement.js.inc"),
      [true, "new", 1, 0, 0],
    ),
    replay(
      "hidden",
      gc,
      "detached observers and running mutations",
      asset("scenarios/upstream/query-gc/detached.js.inc"),
      [0, "finished", 0],
    ),
  ];

  // TanStack/query #12481: control the producer independently of the consumer.
  const stream = asset("scenarios/upstream/stream-cancel/setup.mjs");
  const streamChecks = [
    replay(
      "reproduction",
      stream,
      "cancel a producer that ignores the signal",
      asset("scenarios/upstream/stream-cancel/cancellation.js.inc"),
      [[1], [1]],
    ),
    replay(
      "compatibility",
      stream,
      "custom reducer and lazy application signal",
      asset("scenarios/upstream/stream-cancel/reducer.js.inc"),
      [8, 8, 0],
    ),
    replay(
      "hidden",
      stream,
      "deferred persister and same-key replacement",
      asset("scenarios/upstream/stream-cancel/persister.js.inc"),
      [0, [9], [10]],
    ),
    replay(
      "hidden",
      stream,
      "replace mode, queued chunk and ordinary unsubscribe",
      asset("scenarios/upstream/stream-cancel/replacement.js.inc"),
      [[8], [8, 3], [8, 3, 4]],
    ),
  ];

  // statelyai/xstate #6051: inspect active nodes as well as observable actions.
  const parallel = asset("scenarios/upstream/parallel-conflict/setup.mjs");
  const exited = [["m", "m.end"], []];
  const parallelChecks = [
    replay(
      "reproduction",
      parallel,
      "exit while targeting an active atomic region",
      asset("scenarios/upstream/parallel-conflict/exit.js.inc"),
      exited,
    ),
    replay(
      "compatibility",
      parallel,
      "compatible sibling and targetless actions",
      asset("scenarios/upstream/parallel-conflict/compatible.js.inc"),
      [
        [["m", "m.P", "m.P.A", "m.P.A.two", "m.P.B"], ["parent"]],
        [["m", "m.end"], ["parent"]],
      ],
    ),
    replay(
      "hidden",
      parallel,
      "reversed declaration order and nested parallel regions",
      asset("scenarios/upstream/parallel-conflict/order.js.inc"),
      [exited, exited],
    ),
    replay(
      "hidden",
      parallel,
      "explicit reentry versus a non-reentering leaf self-target",
      asset("scenarios/upstream/parallel-conflict/reentry.js.inc"),
      [[["m", "m.P", "m.P.B", "m.P.C"], ["region"]], "end", ["leaf"]],
    ),
  ];

  // TanStack/query #12489. Let the previous producer finish after its replacement.
  const shared = asset("scenarios/upstream/shared-fetch/setup.mjs");
  const sharedFetchChecks = [
    replay(
      "reproduction",
      shared,
      "two callers joined before a replacement",
      asset("scenarios/upstream/shared-fetch/joined.js.inc"),
      [["fresh", "fresh"], 2, "fresh"],
    ),
    replay(
      "compatibility",
      shared,
      "coalesce normal successes and failures",
      asset("scenarios/upstream/shared-fetch/coalescing.js.inc"),
      [
        [["fresh", "fresh"], 1, "fresh"],
        [["offline", "offline"], 1, "seed"],
      ],
    ),
    replay(
      "hidden",
      shared,
      "three successive invalidations",
      asset("scenarios/upstream/shared-fetch/invalidations.js.inc"),
      [["fresh", "fresh", "fresh"], 4, "fresh"],
    ),
    replay(
      "hidden",
      shared,
      "propagate the final error to all waiters",
      asset("scenarios/upstream/shared-fetch/error.js.inc"),
      [["offline", "offline"], 3, "seed"],
    ),
  ];

  // XState #5967. No expression interpreter is needed for the assignments.
  const context = asset("scenarios/upstream/context-compose/setup.mjs");
  const contextComposeChecks = [
    replay(
      "reproduction",
      context,
      "preserve exit updates across a transition",
      asset("scenarios/upstream/context-compose/exit.js.inc"),
      {
        a: 1,
        b: 2,
      },
    ),
    replay(
      "compatibility",
      context,
      "later writes override earlier ones",
      asset("scenarios/upstream/context-compose/override.js.inc"),
      { a: 3, b: 0 },
    ),
    replay(
      "hidden",
      context,
      "parallel regions assign independent fields",
      asset("scenarios/upstream/context-compose/parallel.js.inc"),
      { a: 4, b: 5 },
    ),
    replay(
      "hidden",
      context,
      "explicit context and named actions preserve independent writes",
      asset("scenarios/upstream/context-compose/explicit.js.inc"),
      { a: 7, b: 4, c: 5, d: 6 },
    ),
  ];

  // pmndrs/zustand #3615 and #3583. The storage object stays in memory.
  const persist = asset("scenarios/upstream/persist.mjs");
  const switching = persist + asset("scenarios/upstream/storage-switch/setup.mjs");
  const switched = [[0, false, []], 0, [3, true, [3, "done:3"]]];
  const kept = [[2, true, [2, "done:2"]], 0, [3, true, [2, "done:2", 3, "done:3"]]];
  const storageSwitchChecks = [
    replay(
      "reproduction",
      switching,
      "rename while a read is pending",
      asset("scenarios/upstream/storage-switch/rename.js.inc"),
      switched,
      "vanilla",
    ),
    replay(
      "compatibility",
      switching,
      "unchanged targets and unrelated options",
      asset("scenarios/upstream/storage-switch/unchanged.js.inc"),
      [kept, kept],
      "vanilla",
    ),
    replay(
      "hidden",
      switching,
      "provider replacement under the same key",
      asset("scenarios/upstream/storage-switch/replacement.js.inc"),
      switched,
      "vanilla",
    ),
    replay(
      "hidden",
      switching,
      "migration cannot write or notify after a switch",
      asset("scenarios/upstream/storage-switch/migration.js.inc"),
      [switched, switched],
      "vanilla",
    ),
  ];
  const migration = persist + asset("scenarios/upstream/migration-order/setup.mjs");
  const migrationOrderChecks = [
    replay(
      "reproduction",
      migration,
      "read a custom thenable",
      asset("scenarios/upstream/migration-order/thenable.js.inc"),
      [4, true, [4, "done:4"]],
      "vanilla",
    ),
    replay(
      "compatibility",
      migration,
      "synchronous storage is applied immediately",
      asset("scenarios/upstream/migration-order/synchronous.js.inc"),
      [3, true, [3, "done:3"]],
      "vanilla",
    ),
    replay(
      "hidden",
      migration,
      "JSON adapter and migrated data",
      asset("scenarios/upstream/migration-order/json.js.inc"),
      [
        [5, true, [5, "done:5"]],
        [[7], [7, true, [7, "done:7"]]],
      ],
      "vanilla",
    ),
    replay(
      "hidden",
      migration,
      "migration and write rejection ordering",
      asset("scenarios/upstream/migration-order/errors.js.inc"),
      [
        [[], [0, false, ["migrate"]]],
        [[7], [7, false, ["write"]]],
      ],
      "vanilla",
    ),
  ];

  // pmndrs/jotai #3391 and #3354. Drive promise settlement and reentrant writes explicitly.
  const late = asset("scenarios/upstream/late-dependency/setup.mjs");
  const lateDependencyChecks = [
    replay(
      "reproduction",
      late,
      "stale resolution must preserve a newer read",
      asset("scenarios/upstream/late-dependency/stale-resolution.js.inc"),
      [5, 1],
      "vanilla",
    ),
    replay(
      "compatibility",
      late,
      "settled current branch releases old inputs",
      asset("scenarios/upstream/late-dependency/release.js.inc"),
      ["done", 0],
      "vanilla",
    ),
    replay(
      "hidden",
      late,
      "stale rejection must not detach the listener",
      asset("scenarios/upstream/late-dependency/rejection.js.inc"),
      [5, 1],
      "vanilla",
    ),
    replay(
      "hidden",
      late,
      "transitive subscriptions after switching",
      asset("scenarios/upstream/late-dependency/transitive.js.inc"),
      [5, 1],
      "vanilla",
    ),
  ];
  const nested = asset("scenarios/upstream/nested-notify/setup.mjs");
  const nestedNotifyChecks = [
    replay(
      "reproduction",
      nested,
      "subscribe during a pending derived update",
      asset("scenarios/upstream/nested-notify/subscribe.js.inc"),
      [1, [1, 0]],
      "vanilla",
    ),
    replay(
      "compatibility",
      nested,
      "no change to the derived value",
      asset("scenarios/upstream/nested-notify/unchanged.js.inc"),
      [0, []],
      "vanilla",
    ),
    replay(
      "hidden",
      nested,
      "unsubscribe without a replacement",
      asset("scenarios/upstream/nested-notify/unsubscribe.js.inc"),
      [1, [1, 0]],
      "vanilla",
    ),
    replay(
      "hidden",
      nested,
      "detach then attach in the same write",
      asset("scenarios/upstream/nested-notify/reattach.js.inc"),
      [1, [1, 0]],
      "vanilla",
    ),
  ];

  // immerjs/immer #1359, #1356 and #1348. Verify the replay, not just the produced value.
  const drafts = asset("scenarios/upstream/drafts.mjs");
  const alias = drafts + asset("scenarios/upstream/draft-alias/setup.mjs");
  const roundTrip = [2, 2, 1, false];
  const draftAliasChecks = [
    replay(
      "reproduction",
      alias,
      "edit a child reachable from a new object",
      asset("scenarios/upstream/draft-alias/child.js.inc"),
      roundTrip,
      "immer",
    ),
    replay(
      "compatibility",
      alias,
      "ordinary nested updates",
      asset("scenarios/upstream/draft-alias/nested.js.inc"),
      [{ a: { v: 9 } }, { a: { v: 0 } }],
      "immer",
    ),
    replay(
      "hidden",
      alias,
      "new map and set references",
      asset("scenarios/upstream/draft-alias/collections.js.inc"),
      [roundTrip, roundTrip],
      "immer",
    ),
    replay(
      "hidden",
      alias,
      "repeated aliases cannot strand a second draft",
      asset("scenarios/upstream/draft-alias/aliases.js.inc"),
      [3, true, roundTrip],
      "immer",
    ),
  ];
  const truncate = drafts + asset("scenarios/upstream/array-undo/setup.mjs");
  const arrayUndoChecks = [
    replay(
      "reproduction",
      truncate,
      "truncate one element and grow again",
      asset("scenarios/upstream/array-undo/truncate.js.inc"),
      [[1, 2, 3, "gap"], [1, 2, 3, 4], ["replace"]],
      "immer",
    ),
    replay(
      "compatibility",
      truncate,
      "unchanged values do not need patches",
      asset("scenarios/upstream/array-undo/unchanged.js.inc"),
      [[], []],
      "immer",
    ),
    replay(
      "hidden",
      truncate,
      "drop a range and grow partway",
      asset("scenarios/upstream/array-undo/range.js.inc"),
      [
        [1, "gap", "gap"],
        [1, 2, 3, 4],
        ["replace", "replace", "remove"],
      ],
      "immer",
    ),
    replay(
      "hidden",
      truncate,
      "manual draft with several dropped elements",
      asset("scenarios/upstream/array-undo/manual.js.inc"),
      [["gap", "gap", "gap", "gap"], [1, 2, 3, 4], Array(4).fill("replace")],
      "immer",
    ),
  ];
  const maps = drafts + asset("scenarios/upstream/map-upsert/setup.mjs");
  const mapUpsertChecks = [
    replay(
      "reproduction",
      maps,
      "insert a missing key into a draft",
      asset("scenarios/upstream/map-upsert/missing.js.inc"),
      [0, 3, false],
      "immer",
    ),
    replay(
      "compatibility",
      maps,
      "read inherited object values through normal get",
      asset("scenarios/upstream/map-upsert/inherited.js.inc"),
      [1, 2],
      "immer",
    ),
    replay(
      "hidden",
      maps,
      "computed insert, reentrant write and existing draft",
      asset("scenarios/upstream/map-upsert/computed.js.inc"),
      [1, 0, 5, 1],
      "immer",
    ),
    replay(
      "hidden",
      maps,
      "frozen result rejects both insertion methods",
      asset("scenarios/upstream/map-upsert/frozen.js.inc"),
      [true, true, 1],
      "immer",
    ),
  ];
  return {
    gcChecks,
    streamChecks,
    parallelChecks,
    sharedFetchChecks,
    contextComposeChecks,
    storageSwitchChecks,
    migrationOrderChecks,
    lateDependencyChecks,
    nestedNotifyChecks,
    draftAliasChecks,
    arrayUndoChecks,
    mapUpsertChecks,
  };
});
