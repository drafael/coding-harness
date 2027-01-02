# Next Shift — Experimental Codex supervisor

This optional supervisor runs one bounded task through the native Codex App Server. A trusted Node.js parent owns the files, request budget, stop decision and verification. If the worker disappears, the parent can start one replacement from the last confirmed file contents.

The [experimental subscription launcher](LIVE.md) completed one live standalone JavaScript assignment on macOS. Recheck the installation, approved subscription and task controls before each run. For offline tests, use synthetic data only. Passing those tests does not qualify a live account, an untrusted project or an unattended host. The [portable skill](../../skills/next-shift/SKILL.md) neither requires nor starts this supervisor.

## Run the offline checks

Follow the [macOS or Linux setup](../README.md). Use Node.js 26 and the **native Codex 0.180.0 executable**. Use the binary, not an npm launcher or shell wrapper. The macOS sandbox blocks child processes and reads under `/Users`, so the binary must be accessible outside that tree.

From this directory, run:

```sh
CODEX_BIN=/absolute/path/to/bin/codex node --test --test-concurrency=1 tests/qualify.ts tests/live.ts
```

Expect 42 [supervisor tests](tests/qualify.ts) and 20 [launcher tests](tests/live.ts). Both drivers create disposable directories under `/private/tmp` (macOS) or `/tmp` (Linux). Each worker has a private home and can connect only to the fixture's loopback port. The parent does not pass through your environment or use a real API key. No sign-in or package installation is required.

The tests kill real workers and exercise Codex with scripted Responses events. The session-loss case injects a `thread/closed` notification into a real connection. It tests the parent's reaction, not every cause of session loss. The supervisor suite compares text files. The launcher suite also executes synthetic JavaScript candidates in fresh, network-disabled processes.

## What the parent controls

[runShift](supervisor.ts) takes an approved snapshot, limits, trusted callbacks and an `AbortSignal`. For the fixture API, the caller must create a fresh private directory directly under `/private/tmp` (macOS) or `/tmp` (Linux) with `active/files.json` containing the exact bytes of `JSON.stringify(files)`. Use a simple directory name containing only letters, digits, dots, underscores or hyphens. Never reuse a claimed directory.

- **Tools:** The parent checks that Codex started an ephemeral, read-only thread with isolated dynamic tools. It supplies `repo_read`, `repo_edit` and `repo_test`. File names are keys in the snapshot, not filesystem paths. Only the parent writes the checkpoint.
- **Edits:** A read returns the snapshot version. An edit must use the current version and match exactly once in an editable file. A missing or ambiguous match gives feedback. A stale version stops the run. A new edit can still repeat an earlier change, so the verifier must check the result.
- **Requests:** The parent disables native request, stream and unbounded connection retries. It counts each provider admission before dispatch, including retries. In the offline suite, one simulated HTTP 429, 502, 503 or 504 can trigger one retry after 250 ms. Scheduling spends the retry even if the worker dies during the wait. Other errors stop the run.
- **Recovery:** Each attempt uses one App Server turn, which can make several requests. A killed worker, unexpected clean exit or closed thread during an unfinished turn can use the one approved replacement. The parent waits for closure and callback cleanup, rechecks the checkpoint and starts a fresh thread. It never resubmits a tool call or resumes conversation history. The absolute deadline (Unix milliseconds), request and tool limits span both attempts.
- **Verification:** A completed turn needs a nonblank final message and a clean exit. `verify` must independently check the frozen files and return `true`. The parent then calls it again with the same bytes. Use fresh state each time. Never replay external effects. A failed check or replay cannot trigger a replacement.

`fixture` returns a buffered synthetic event stream or a simulated HTTP error number. `check` returns only public feedback. All callbacks must be bounded, honor cancellation and finish cleanup before settling. The parent waits for them; a blocked callback can delay shutdown. Do not connect the fixture to a live provider. The live launcher uses a separate `subscription` callback and phase directories. It validates Sol’s namespaced tools and runs the credential reader outside the App Server.

## Stop and inspect

From the run directory, request cancellation with `mv active stop-requested`, or abort the caller's signal. The parent also moves `active` to `stop-requested` on a hold. If `awaiting-review` already exists, retention won the race. A stop cannot undo an earlier edit.

Check `closed.json` for the outcome and cumulative counts. A stop request alone does not confirm shutdown. Treat missing closure evidence as unresolved. Inspect `events` for worker exits, request admissions, edits and verification hashes. Review `awaiting-review/files.json` against the approved baseline before accepting it.

The parent must survive the shift. It does not authenticate approval, enforce costs across separate runs, restart itself, publish changes or recover a workstation. The OS sandbox is a fixture control, not a general isolation policy for arbitrary binaries or services.

Created by [Denys Rafael (@drafael)](https://github.com/drafael) for [coding-harness](https://github.com/drafael/coding-harness). [MIT License](../../LICENSE).
