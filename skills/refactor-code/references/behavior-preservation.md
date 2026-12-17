# Checking that behavior stays the same

Start from the boundary a caller uses. A private implementation can change substantially while the contract stays the same. A one-line edit can also change when an error occurs or whether a write happens.

## Identify what a caller can observe

Choose the relevant cases rather than testing every category.

| Concern | What to compare |
|---|---|
| Results | Values, precision, ordering, duplicates, missing values, and empty results. |
| Errors | Which inputs fail, when they fail, and which error types, codes, or documented messages reach the caller. |
| Effects | Writes, notifications, calls, and their order relative to validation, success, or failure. |
| State | Mutation, object identity where it matters, snapshots versus live views, and valid transitions. |
| Compatibility | Public signatures, wire and storage formats, configuration keys, and defaults. |
| Concurrency and resources | Ordering guarantees, cancellation, cleanup, and ownership on success and failure. |
| Performance | Established latency, memory, or throughput requirements under comparable workloads. |

Distinguish documented guarantees, observed behavior, and assumptions. Avoid freezing internal call counts or helper names unless they express a real contract, such as a single charge.

## Establish a baseline before editing

1. Choose a representative input and the edge or failure case most likely to distinguish the implementations. Identify the relevant revision, setup, and test command.
2. Run the smallest existing check that reaches the boundary. Record enough to repeat it. Use isolated fixtures for destructive or externally visible effects. Do not replay real payments or notifications.
3. When coverage is missing, observe the original behavior through a stable entry point. If authorized, add a focused characterization test and run it against the original implementation before touching production code.
4. Compare the observation with the contract. A characterization test describes what happens, not what should happen. If invalid input unexpectedly succeeds, check callers and requirements before preserving that outcome in a permanent test. Keep a requested bug fix separate.

## Handle weak evidence

| Situation | Next step |
|---|---|
| An existing check fails | Record the original failure. Continue only if it does not obscure the affected behavior. Distinguish a new failure from the baseline. |
| No relevant test exists | Use a narrow characterization test or a reproducible example with the same inputs before and after. Avoid building an unrelated harness. |
| Results vary | Check the clock, ordering, shared state, randomness, and external dependencies as relevant. Compare the required invariant. A successful retry does not erase a flaky result. |
| A test depends on private structure | Establish a behavior check first. Replace the structural assertion only if it is not itself a contract. Do not weaken a test to make a change pass. |
| Only mocks are available | Report what the mock verified. A call to a repository does not prove that a transaction committed. |
| Execution is blocked | Name the blocker and the smallest missing check. Use available static evidence without claiming runtime equivalence. Defer a risky edit if the missing evidence is decisive. |

## Compare like with like

Repeat the same checks after the change with equivalent inputs, configuration, and initial state. Investigate any difference before broadening the work. A passing build or unrelated suite does not prove preservation. Report pre-existing failures, new discrepancies, and the most important untested path.

### Example: eager versus lazy evaluation

In Java, `value.orElse(createDefault())` evaluates `createDefault()` before calling `orElse`. With `value.orElseGet(this::createDefault)`, the supplier runs only for an empty optional.

Compare a present value and an empty value. If creating the default increments a counter, writes a record, or can throw, the present-value case exposes a difference even when ordinary return values match. Do not make that change as a style cleanup.

### Example: moving validation

Suppose a handler currently validates the entire batch before saving any record. Combining validation and persistence in one loop may leave earlier records saved when a later item fails.

Try an invalid second item. Compare both the error and the persisted records after the operation finishes. A mock can show that a write was attempted; only a check at the storage boundary can establish whether partial data survived.
