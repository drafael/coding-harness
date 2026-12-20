# Regression evidence

Use this guide when the result is surprising or the runner's summary could hide what happened.

## Check what actually ran

- Identify the test by its full name and suite, or identify the exact consumer, command, and input for a non-test check. Confirm that filters, tags, shards, and configuration selected it.
- Check that the relevant assertion ran. A skipped, disabled, or expected-failure case isn't a normal pass. Await asynchronous assertions and ensure that a missing callback or an empty input can't bypass them.
- If a result looks stale, check which module, build output, or package the runner loaded. Use the project's supported rebuild or uncached command if needed. Don't delete shared caches.
- Inspect the specific failure. A setup error before the target path, an unrelated failing suite, or a coverage threshold failure doesn't reproduce a runtime defect.

A successful process can still hide a failing assertion. For example, the [Node.js test runner](https://nodejs.org/api/test.html#todo-tests) doesn't count failures marked TODO toward its exit code. Other runners have different semantics.

## Compare like with like

Keep the check, fixtures, selected cases, runner options, and relevant environment equivalent. Reset state the check owns. Rebuild affected artifacts as the project requires. Deliberately vary only what the fix needs to change.

If you correct a bad assertion or fixture after the first run, demonstrate the corrected check against the affected behavior again before claiming red → green. If that's no longer possible, state which version you tested and which comparison is missing.

## Match the evidence to the contract

| Claim | Relevant failure | Insufficient evidence |
|---|---|---|
| A supported consumer still compiles | The unchanged consumer fails at the affected call with the expected diagnostic | Missing compiler, wrong project, or unrelated type error |
| A configuration remains valid | The real loader rejects a documented valid input | Failure to locate the fixture |
| A service accepts a request | A controlled request reaches the service and gets the wrong response | A client mock returns the desired response |
| A regression test protects the fix | The case fails on the affected version and passes on the corrected one | A passing suite without evidence that the case ran |

If the focused test passes but a wider check fails, report both. Call a failure pre-existing only if comparable baseline evidence supports that claim.
