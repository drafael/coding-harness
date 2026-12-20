# Difficult reproductions

Start with the condition that distinguishes the bug from a successful run. Use existing test facilities before adding new ones.

## Intermittent and asynchronous failures

- Record the relevant seed, input, event order, clock, or environment when available. Check whether the test itself leaks state or completes before the assertion.
- Wait for an observable event or completion signal. A timeout bounds a wait; it doesn't prove that an operation happened or was cancelled.
- Control time only when the contract depends on it. Advancing a fake clock doesn't complete real network or filesystem operations.
- For rejection or cancellation, verify the promised outcome and any required absence of side effects after the operation settles. Restore the clock, mocks, and listeners.

Repeated runs can estimate how often a symptom appears. Report failures and attempts under comparable conditions. Never discard a failed run or claim that a passing retry disproves a race.

## Concurrency and ordering

Use an existing barrier, latch, deferred result, or controlled dependency to hold one operation at a known point. Start the second operation, observe the required event, then release the first. Assert the final observable result, not the order of private calls.

Release blocked work even if an assertion fails. Join or await outstanding tasks and close resources the check created. Avoid arbitrary sleeps, forced serialization that hides the defect, and production hooks added solely to stage the race.

One forced interleaving demonstrates that ordering only. For claims about transactions or locks, use the relevant engine and independent connections when the behavior depends on them.

## Integration boundaries

- For a query, exercise the relevant schema and database semantics. A repository mock can demonstrate caller behavior, not query correctness.
- For compatibility, use the affected producer and consumer versions with a representative payload. A new writer reading its own output misses older readers.
- For browser interactions, reproduce the event and visible result in a suitable component or browser test. A handler call alone can't establish focus or event propagation.

Use only authorized infrastructure and safe data. If the necessary boundary isn't available, identify which narrower claim you can check and which remains open. Ask before starting new infrastructure, downloading dependencies, or contacting an external service outside the approved scope.
