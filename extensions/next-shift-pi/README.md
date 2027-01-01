# Next Shift — Experimental Pi supervisor

This reference implementation shows how a trusted Node.js parent supervises **one approved local task**. It controls a fixed set of text files, runs one restricted Pi SDK worker at a time and can replace a lost worker once. The portable `next-shift` skill works without it.

**Only the offline tests are supported here.** Do not install these files as interactive Pi extensions or run the fixture verifier on untrusted code. The tests do not qualify a host for unattended work.

## Run the offline checks

Use macOS with `/usr/bin/sandbox-exec`, Node.js 26 and an existing Pi 1.12.0 installation. From this directory, set `PI_PACKAGE` to the package directory containing `dist/bundle/cli.js`:

```sh
PI_PACKAGE=/absolute/path/to/node_modules/@earendil-works/pi-coding-agent \
  node --test tests/qualify.ts
```

Expect 77 passing tests. The [driver](tests/qualify.ts) denies networking to the test parent and its children through the macOS sandbox and removes each private workspace afterward. It runs Pi with [scripted responses](tests/worker.ts) and exercises the SDK with synthetic credentials. A [test-only transport](tests/transport.mjs) replaces `fetch` for simulated repairs, retries and crash recovery. No account or API key is needed.

## Integration boundary

The trusted host calls [prepareShift](supervisor.ts) directly and stays alive until the result settles, including during cancellation. The [test parent](tests/parent.ts) supplies synthetic inputs and callbacks. A real host must authenticate approval, recheck the workspace and remaining allowances before dispatch, protect the stop channel and isolate workers and checks. Those controls are not supplied by the portable skill.

- **Inputs:** Bind the approved base, prompt, paths, checks and limits to this run. Create a fresh private absolute `directory` outside the repository with `active/files.json` containing the exact bytes of `JSON.stringify(files)`. Include only approved model-visible text. The `editable` names must be keys in `files`. This launcher disables skill and context file discovery. Include the agreed behavior and project constraints in the prompt. Keep secrets out of the snapshot and prompt; the prompt is a process argument.
- **Limits:** `prepareShift` captures the limits when called. Changing the original settings object does not change the prepared run. `deadline` is absolute Unix time in milliseconds. `attemptMs`, `turns` and `tools` apply per attempt. `attempts` is 1 or 2. The task shares one native retry and a total `requests` allowance across attempts. Scheduling a retry consumes it, even if the worker dies during backoff. A successful response does not replenish it. The SDK uses SSE with provider retries, cache warming and compaction disabled. Admissions are not HTTP receipts or a spending cap.
- **Checks:** `check(files, signal)` returns public feedback. The worker must finish with a nonblank text reply before the parent calls `verify(files, signal)`. The SDK reports whether the reply contains text, not the text itself. Keep both callbacks asynchronous, isolated and time-bounded. On abort, cancel subprocesses and wait for cleanup before settling.

### Continuing an assignment

Every `prepareShift` call starts new counters with one native retry available. A new call does not restore a previous shift's balances. The caller must enforce the remaining assignment limits across calls, including work in flight. If the retry was already spent, prevent another retry before dispatch or hold the task. Checking the log afterward is too late.

### Independent verification and replay

The supervisor calls `verify` **once**. The caller must perform both checks inside that callback before returning `true`:

1. Run the independent verifier on the captured candidate. Stop on failure.
2. Repeat the same checks on identical bytes with fresh test state. Never replay external effects.
3. Record both verdicts or why replay did not run. Withhold the candidate if either check fails, results disagree or replay cannot run safely within the remaining budget.

The test parent starts a fresh [fixture verifier](tests/verify.mjs) process for each pass on `cap.mjs`. It checks each process's exit status, input digest and observed values against independent expectations. The `replay-failure` and `replay-mismatch` cases inject faults only on the second pass. Neither may produce `awaiting-review`.

### Check failures

Cancellation and deadlines take priority. Otherwise, return concise feedback from `check` for compilation errors and public test failures. If the candidate causes a public test to exceed its own time limit, stop the test and confirm cleanup before returning feedback. The same worker can revise the change within its remaining budget. The tool call still counts. If the runner fails or cleanup is uncertain, throw instead. The supervisor stops the task with `control failure`.

Never send independent results to the worker. If an independent check times out, stop it, confirm cleanup and return `false` from `verify`. Report unavailable verification separately from an incorrect answer. The offline tests exercise this distinction with a scripted worker, not a live model.

### SDK worker

The SDK tests stage `supervisor.ts`, `sdk.ts` and [worker.ts](worker.ts) together with a sibling `node_modules` link to the reviewed Pi installation's module directory. The host must verify the runtime and staged files, protect the code, check runner and control records from worker writes, and enforce OS-level process, filesystem and network restrictions. Node permissions alone are not a sandbox.

The [SDK launcher](sdk.ts) reads the selected `openai-codex` OAuth entry from the approved profile, drops read access to that file before importing the worker and keeps only the access token and expiry in memory for authentication. The token must remain valid for more than five minutes beyond the task deadline. There is no refresh or API-key fallback. The launcher checks registration of the worker and final guard. The worker checks `openai-codex/gpt-6.2-sol`, subscription OAuth, medium reasoning and the four tools before asking the supervisor to admit each request.

In `preflight` mode, deny networking independently. Expect one admission, worker exit 72 before dispatch, no assistant answer or tool call, and a `hold` outcome. Exit 76 indicates a configuration, guard or SDK failure. A successful preflight does not authorize a live run. The `live` mode enables Node networking without restricting destinations. The overnight trial used a separate sandbox and a transport guard that checked the exact endpoint and refused redirects. This package does not include those live controls. Live work requires separate approval, independently enforced controls and a fresh run directory.

The worker can list files, read a named file, request a unique exact replacement or run the public check. Only the parent publishes edits. If the requested text is missing or matches more than once, the worker can correct the request. The failed call counts against the tool limit and leaves the checkpoint unchanged. Malformed IPC requests and out-of-scope edits still stop the task.

Each reminder counts the current turn and shows the smaller of the remaining turn and request allowances. The last reminder asks for a final reply without tools. It does not grant an extra turn or waive independent verification.

After a crash or interrupted session, the parent waits for worker closure and public-check cleanup, then reconciles the checkpoint and remaining limits. If the session exits unexpectedly during a follow-up turn, the parent can recover whether or not it has admitted the next request. A replacement sees the saved files, not the previous conversation. A failed IPC reply alone cannot authorize recovery.

## Stop and inspect

From the approved run directory, request cancellation with `mv active stop-requested`. A successful rename records intent; it does not confirm shutdown. If `awaiting-review` already exists, retention won the race. A stop cannot undo a completed action or recall a remote request.

Read `closed.json` for the outcome and `events` for attempt counts, exits, request admissions and checkpoint hashes. The supervisor waits for the direct worker to close and for check callbacks to settle. A callback that blocks or ignores cancellation can delay shutdown. Without a closure record, treat worker state as unknown. Review `awaiting-review/files.json` against the approved baseline before accepting a result. Never reuse a claimed directory.

The host must confirm descendant shutdown separately. This module does not recover a lost parent, schedule work or publish changes.

## Evidence from earlier trials

In controlled live trials, replacement workers continued from a saved edit after a crash and from a checkpoint after an unexpected session exit. In a separate eight-hour window, a temporary host independently verified and replayed 282 of 296 started assignments across 22 repeated tasks. Two assignments recovered through native retries. The host supplied the sandbox, queue and verifier.

On Chat4J, the owner accepted a conversation title repair. A search repair passed the functional checks but issued up to 481 SQL statements for 20 matches. The supervisor stopped the revision because the public check threw an exception on timeout. The merged search fix required attended work. These trials do not qualify other hosts or projects.

Created by [Denys Rafael (@drafael)](https://github.com/drafael) for [coding-harness](https://github.com/drafael/coding-harness). [MIT License](../../LICENSE).
