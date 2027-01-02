# Next Shift — Experimental Claude Code supervisor

This offline example runs one bounded assignment through Claude Code in print mode. A trusted Node.js parent owns the files, limits and stop decision. If the worker disappears, the parent can start one replacement from the last confirmed checkpoint.

**Use synthetic data only.** This example does not qualify a live account, an untrusted project or unattended delivery. The [portable skill](../../skills/next-shift/SKILL.md) neither requires nor starts the supervisor.

## Run the offline checks

Follow the [macOS or Linux setup](../README.md). Use Node.js 26 and the trusted native Claude Code 2.1.358 executable. On macOS, the resolved binary path must contain only letters, digits, slashes, dots, underscores or hyphens. Do not use a shell wrapper. From this directory, run:

```sh
CLAUDE_BIN=/absolute/path/to/claude node --test tests/qualify.ts
```

Expect 51 passing tests. The [driver](tests/qualify.ts) runs the real CLI with disposable profiles and a scripted Anthropic Messages endpoint on loopback. It kills workers, ends a session between turns and injects conflicting events into the output stream. The verifier checks synthetic text files in fresh directories without executing candidate code. No package installation, sign-in or background service is required.

## Why use fresh sessions?

Claude Code’s [background supervisor](https://code.claude.com/docs/en/agent-view#the-supervisor-process) can restart workers. In [print mode](https://code.claude.com/docs/en/cli-reference), an external caller can reopen a saved turn with [`CLAUDE_CODE_RESUME_INTERRUPTED_TURN`](https://code.claude.com/docs/en/env-vars). Neither a replacement process nor a successful exit proves that the latest instruction was saved and continued. A per-request retry limit also resets on restart. See the [Claude host checks](../../skills/next-shift/references/claude.md) for the distinction.

This example uses `--bare --no-session-persistence` with native tools and MCP servers disabled. Each attempt gets a new session ID, private home and synthetic key. The sandbox blocks child processes, access to the checkpoint and outbound connections except to the fixture. The parent checks the CLI version, model, permissions, tools, session and prompt before admitting the request.

## Caller contract

Call [runShift](supervisor.ts) only after approval. Supply `claude`, a prompt, a text map `files`, its editable keys, a deadline in Unix milliseconds, a positive request limit and `attempts` of 1 or 2. Create a fresh private directory directly under `/private/tmp` (macOS) or `/tmp` (Linux) using letters, digits, dots, underscores or hyphens. Create only `active/` and write the exact bytes of `JSON.stringify(files)` to `active/files.json`.

- **Requests:** `fixture` returns synthetic assistant text or a simulated HTTP status. Never connect it to a live provider. The parent counts every dispatch, including retries and corrections. It allows one native retry for HTTP 429, 502, 503, 504 or 529. Returning the error to Claude spends the retry, even if the worker dies during backoff. The retry watchdog is off.
- **Edits:** A proposal such as `{"version":0,"changes":{"one.txt":"new text"}}` replaces complete file contents. Keys are not paths. The parent requires a matching user message, assistant reply and successful `end_turn` result. It checks the version and every key before replacing the snapshot in one rename.
- **Corrections:** `check` returns an empty string on success or public feedback for another turn. Throw on infrastructure failure. The parent keeps the latest feedback and confirmed files across attempts, not conversation history.
- **Recovery:** An unexpected `SIGKILL`, `SIGTERM` (including exit 143) or clean exit before completion can use the replacement allowance. The parent waits for process-group closure and callback cleanup, then rechecks stop state, deadline, checkpoint and remaining requests. A malformed result, failed verification or owner stop cannot trigger recovery.
- **Verification:** After a completed turn and clean exit, the parent calls `verify` twice with identical frozen files. Return `true` only after independent checks pass. Use fresh state each time. Check for duplicate edits even when the version is current. Never replay external effects.

Callbacks must be bounded, honor cancellation and finish cleanup before settling. A blocked callback can delay shutdown.

## Stop and inspect

Abort the caller’s signal or run `mv active stop-requested` from the run directory. **Do not kill the worker to cancel:** that can trigger a replacement. The parent also moves `active` to `stop-requested` on a hold. Stopping cannot undo earlier edits. If `awaiting-review` already exists, retention won the race.

Inspect `events` for attempts, requests, retries, checkpoint hashes and verdicts. Require both `closed.json` with outcome `awaiting review` and `awaiting-review/files.json` before review. If the parent dies or the receipt is missing, confirm shutdown independently. Never reuse a claimed directory. The supervisor does not commit, publish or merge changes.
