# Next Shift — Experimental OpenCode supervisor

This optional supervisor runs one bounded assignment through OpenCode’s managed service. If the service dies, a surviving Node.js parent can start one replacement. OpenCode resumes the session; the parent decides whether to admit another request or accept an edit.

For an explicitly approved standalone JavaScript assignment, follow the [live launcher guide](LIVE.md). The launcher uses an isolated subscription reader, not credentials from an OpenCode profile. The offline tests use only synthetic responses. The [portable skill](../../skills/next-shift/SKILL.md) neither requires nor starts it.

## Run the offline checks

Follow the [macOS or Linux setup](../README.md). Use Node.js 26 and the native OpenCode 2.6.7 executable. Use a trusted binary outside `/Users`, not a shell wrapper. No sign-in, package installation or existing service is needed.

From this directory, run:

```sh
OPENCODE_BIN=/absolute/path/to/opencode node --test --test-concurrency=1 tests/qualify.ts tests/live.ts
```

Expect 50 [supervisor tests](tests/qualify.ts) and 27 [launcher tests](tests/live.ts). The launcher tests use disposable copies with synthetic credentials and network-disabled transport. The supervisor test driver starts disposable services under `/private/tmp` (macOS) or `/tmp` (Linux), kills real processes and uses the authenticated session API to interrupt a turn or delete a test session. It also injects API failures, a mismatched prompt and changes during restart. The provider streams scripted text. The verifier checks text files in fresh directories without executing candidate code.

## How recovery works

OpenCode can [resume interrupted work during startup](https://github.com/anomalyco/opencode/blob/e78283a2217c8c7501c5b45a4687ab1781f8e8c2/packages/core/src/session/execution/restart.ts), before an API client reconnects. Recovery can repeat effects. This example disables native tools and keeps the checkpoint outside the service’s writable home. The sandbox permits outbound connections only to the authenticated loopback gateway. The service uses a private database and an ephemeral loopback port.

- **Service loss:** The parent waits for the old process group to disappear and the provider callback to settle. It rechecks the checkpoint, configuration and remaining limits before starting `serve --service` again. The gateway waits for the parent to match the registered PID, version, session, model, directory and outstanding prompt. For an interrupted request, the parent lets OpenCode resume instead of submitting the prompt again.
- **Session loss:** If the service reports that the exact session is missing, the parent can use the same replacement allowance to start a fresh session with the last confirmed files and public feedback. An interrupted or failed turn, an API connection error alone or a failed check does not authorize replacement.
- **Retries:** The parent counts each admission before dispatch. It allows one native retry for HTTP 429, 502, 503 or 504. The live reader also maps selected pre-header connection errors to this same retry. Returning that status to OpenCode spends the retry, even if the service dies during backoff. The absolute deadline and request count span all corrections, retries and recovery.

## Offline caller contract

Call [runShift](supervisor.ts) only after approval. Supply `files` as a text map, `editable` as a subset of its keys, a prompt, a deadline in Unix milliseconds, a positive request limit and `attempts` of 1 or 2. Create a fresh private directory directly under `/private/tmp` (macOS) or `/tmp` (Linux) using letters, digits, dots, underscores or hyphens. Create only `active/` and write the exact bytes of `JSON.stringify(files)` to `active/files.json`.

1. `fixture` returns synthetic assistant text or an HTTP error number. Never connect it to a live provider. A proposal such as `{"version":0,"changes":{"one.txt":"new text"}}` replaces complete file contents. Keys are not filesystem paths. The parent accepts only the current version, editable keys and a matching successful turn. It commits the entire proposal in one rename.
2. `check` returns an empty string on success or public feedback for another turn. Throw on infrastructure failure. Once the service closes, the parent calls `verify` twice on identical frozen files. Return `true` only after independent checks pass. Use fresh state each time and never replay external effects. A current version alone cannot rule out a duplicated edit.
3. Keep callbacks bounded, honor their abort signals and finish cleanup before settling. A blocked callback can delay shutdown.

## Stop and inspect

Abort the caller’s signal or run `mv active stop-requested` from the run directory. The parent also moves `active` to `stop-requested` on a hold. Cancellation cannot undo an earlier edit. If `awaiting-review` already exists, retention won the race.

Check `events` for attempts, requests, retries, checkpoint hashes and verdicts. Require both `closed.json` with outcome `awaiting review` and `awaiting-review/files.json` before review. A missing receipt is not proof of shutdown. If the parent dies, the detached service can survive; confirm ownership and closure before removing its private data. Never reuse a claimed directory. The supervisor does not commit, publish or merge changes.
