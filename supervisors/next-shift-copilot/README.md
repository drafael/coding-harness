# Next Shift — Experimental GitHub Copilot CLI supervisor

This optional supervisor runs one bounded assignment through Copilot CLI’s [Agent Client Protocol (ACP) server](https://docs.github.com/en/copilot/reference/copilot-cli-reference/acp-server) over standard input and output. A trusted Node.js parent owns the files, limits and stop decision. If a worker or session disappears, the parent can start one replacement from the last confirmed snapshot.

For one approved standalone JavaScript assignment, use the [live launcher](LIVE.md). Copilot CLI is the worker. The model uses the approved ChatGPT subscription, **not GitHub Copilot billing**. The [portable skill](../../skills/next-shift/SKILL.md) neither requires nor starts this supervisor.

## Run the offline checks

Follow the [macOS or Linux setup](../README.md). Use Node.js 26 and the native Copilot CLI 1.0.129 executable. Use a trusted binary outside `/Users`, not the npm launcher. Check the executable’s version rather than relying on the package version. From this directory, run:

```sh
COPILOT_BIN=/absolute/path/to/copilot node --test --test-concurrency=1 tests/qualify.ts tests/live.ts
```

Expect 52 [supervisor tests](tests/qualify.ts) and 27 [launcher tests](tests/live.ts). Both suites create disposable profiles under `/private/tmp` (macOS) or `/tmp` (Linux). Copilot unpacks its runtime into each new profile, so allow a few minutes for the suite. No sign-in, package installation or persistent service is required.

The tests kill real workers and use scripted Chat Completions responses. They inject ACP errors, conflicting messages and permission requests into a real worker’s output stream. The missing-session case tests how the parent handles that error, not how often a session disappears. The supervisor tests verify synthetic text without running it. The launcher tests use synthetic credentials, a network-disabled reader and disposable offline JavaScript checks. Neither suite uses subscription quota.

## Why use a fresh session?

In offline trials with this release, killing Autopilot during its first continuation could leave a session ID without loadable history. Waiting before the kill changed the outcome. A delay is not a reliable checkpoint. Copilot’s [AI credit limit](https://docs.github.com/en/copilot/how-tos/copilot-cli/use-copilot-cli/set-session-limit) is also a soft limit, not an assignment-wide request cap.

The parent starts a fresh ACP session instead of using Autopilot or `--resume`. It disables built-in MCP servers and offers no tools. The sandbox blocks child processes, checkpoint access and outbound connections except to the authenticated loopback gateway. Each attempt gets a private home and synthetic key. Copilot’s saved history is never used for recovery.

## Offline caller contract

Call [runShift](supervisor.ts) only after approval. Supply `copilot`, a prompt, a text map `files`, its editable keys, a deadline in Unix milliseconds, a positive request limit and `attempts` of 1 or 2. Create a fresh private directory directly under `/private/tmp` (macOS) or `/tmp` (Linux) using letters, digits, dots, underscores or hyphens. Create only `active/` and write the exact bytes of `JSON.stringify(files)` to `active/files.json`.

- **Requests:** `fixture` returns synthetic assistant text or a simulated HTTP status. Never connect it to a live provider. The parent checks the model, prompt and absence of tools before dispatch. One HTTP 429, 502, 503 or 504 can trigger a native retry. Returning the error spends the retry, even if the worker dies during backoff. All corrections, retries and replacements share the request limit and deadline.
- **Edits:** A proposal such as `{"version":0,"changes":{"one.txt":"new text"}}` replaces complete file contents. Keys are not paths. The parent requires matching session and request IDs, the exact assistant text and an ACP `end_turn`. It checks the version and every key before replacing the snapshot in one rename.
- **Corrections:** `check` returns an empty string on success or public feedback for another turn. Throw on infrastructure failure. The parent keeps the last confirmed files and feedback across attempts.
- **Recovery:** An unexpected `SIGKILL`, a clean exit during unfinished work or a missing-session error for the exact outstanding prompt can use the replacement allowance. The parent waits for process-group closure and callback cleanup, then rechecks the checkpoint, stop state and remaining limits. An ACP cancellation, failed verification or loss during final shutdown cannot reopen the assignment.
- **Verification:** After `session/close` succeeds and the worker exits cleanly, the parent calls `verify` twice with identical frozen files. Use fresh state each time. Return `true` only if all independent checks pass. Check for duplicate edits even when the version is current. Never replay external effects.

Keep callbacks bounded, honor cancellation and finish cleanup before settling. A blocked callback can delay shutdown.

## Stop and inspect

Abort the caller’s signal or run `mv active stop-requested` from the run directory. **Do not signal the worker to cancel.** In ACP mode an interrupted process can exit zero without a final answer, which can trigger recovery. The parent also moves `active` to `stop-requested` on a hold. Stopping cannot undo earlier edits. If `awaiting-review` already exists, retention won the race.

Inspect `events` for attempts, requests, retries, checkpoint hashes and verdicts. Require both `closed.json` with outcome `awaiting review` and `awaiting-review/files.json` before review. If the parent dies or the receipt is missing, confirm shutdown independently. Never reuse a claimed directory. The supervisor does not commit, publish or merge changes.
