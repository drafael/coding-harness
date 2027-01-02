# Run one live Codex assignment

These instructions cover the qualified **macOS** route. [Linux setup and limits](../README.md) cover offline checks with synthetic credentials. Do not treat a Linux rehearsal as live-provider qualification.

**Experimental.** One live run produced a local JavaScript candidate that passed 23 checks twice. Recovery and cancellation were exercised with synthetic responses, not by interrupting a live request. This does not qualify other installations, projects or credentials.

Use [live.ts](live.ts) for one standalone `.mjs` default export that takes and returns a JSON value. The trusted caller owns the checks. The restricted Codex CLI worker can read the approved text, propose edits to one file and request public checks. It cannot run shell commands, access the project or publish changes.

**`run` sends approved content to GPT-6.2 Sol at medium effort and consumes ChatGPT subscription quota.** Neither a digest nor a passing preflight authorizes execution. For synthetic provider tests, use the [offline suite](README.md#run-the-offline-checks) instead.

## Agree before starting

- Require a reviewed, stable checkout, macOS with `/usr/bin/sandbox-exec`, Node.js 26 and the native Codex CLI 0.180.0 executable. The trusted Node parent must survive. Recheck isolation and version pins after any change.
- Agree on the visible files, prompt, editable file, known-good control, public and private checks, private run location, deadline, limits, stop procedure and delivery. Never put secrets, the control or private tests in model-visible text. Use trusted source only. Running a candidate in isolation does not protect against a hostile build or a dishonest test result.
- Approve the existing Codex ChatGPT login, one preflight admission without dispatch and live DNS and HTTPS for the isolated [subscription reader](subscription.ts) only. The native worker uses an ephemeral App Server thread and an authenticated loopback connection. The reader sends a single POST per admission to `https://chatgpt.com/backend-api/codex/responses` with redirects disabled. The OS permits DNS and TCP 443, not a hostname allowlist. Destination control relies on the reviewed reader. There is no sign-in, refresh, API-key fallback or model substitution.
- Count every admission, including retries. One replacement after confirmed loss and one cumulative retry share the same request and tool limits. Eligible errors are HTTP 429/502/503/504 or a connection reset, temporary DNS failure, timeout or socket loss reported by fetch before headers. An incomplete response, a transport process timeout or a failed private check stops the run. Limits are not a monetary cap. No recovery after parent loss.

## Response checks

HTTP 200 alone is not enough. The subscription endpoint can omit `Content-Type` on a valid event stream. In that case the reader also checks framing, requires a single creation event and a completion with the same response ID, and checks the reported model. A conflicting content type, missing completion or inconsistent usage stops the run. The reader records only fixed failure categories, not the response body.

## Prepare a private assignment

After approval, set `CODEX_BIN` to the native executable and `CODEX_AUTH` to the canonical path of the owner-only, single-link Codex `auth.json`. Pass paths, never token values. The reader checks the account and requires token expiry more than five minutes beyond the absolute deadline. Use simple absolute paths with letters, digits, slashes, dots, underscores and hyphens. A credential file change invalidates the pins.

Save JSON outside the checkout and run directory. Replace `0` with the approved UTC deadline in Unix milliseconds. File keys are snapshot names, not destinations. Include unique case IDs. The baseline must fail at least one public and one private case for the intended reasons. The control must pass all cases. Each case has five seconds in a fresh offline process and compares exact `JSON.stringify` output, including object key order. Only failed public IDs or a pass notice go back to the worker.

```json
{
  "mode": "codex-live",
  "prompt": "Repair floor.mjs. Replace negative numbers with zero, preserve other numbers and run repo_test.",
  "files": { "floor.mjs": "export default n => n;" },
  "editable": "floor.mjs",
  "control": "export default n => Math.max(0, n);",
  "cases": [
    { "id": "negative", "public": true, "input": -2, "expected": 0 },
    { "id": "fraction", "public": false, "input": -0.25, "expected": 0 },
    { "id": "positive", "public": false, "input": 3, "expected": 3 }
  ],
  "deadline": 0, "requests": 10, "tools": 15
}
```

## Check, preflight and run once

From this directory, use a minimal trusted environment with the two exported paths. Set `task` to the private input and `root` to a new directory name directly under `/private/tmp`. Do not create the directory yourself.

1. Run `node live.ts check "$root" < "$task"`. Compare the returned pins with the agreement. Set `digest` to the returned digest. This reads credential file metadata, not its contents. It starts no worker.
2. Run `node live.ts preflight "$root" "$digest" < "$task"`. Confirm `preflight/controls.json` names the expected defects. The reader validates the first native request without external networking. The parent deliberately refuses that request, so `preflight/closed.json` says `provider failure`. Require a successful launcher exit and `preflight.json` with the matching digest, one admission and zero dispatches. Preflight is bounded to 90 seconds.
3. Recheck authority, time, baseline and stop state. Run `node live.ts run "$root" "$digest" < "$task"` once. The live phase ends at the earlier of the agreed deadline and 20 minutes from launch. Each transport process has at most 120 seconds. Never recreate a run to reset an allowance.

To stop, signal the launcher with `SIGTERM` or rename the current phase’s `active` directory to `stop-requested`. Do not kill the worker to cancel. Confirm closure and reconcile any in-flight dispatch. Cancellation cannot undo a completed request.

Require a successful exit, `run/receipt.json` and `run/closed.json` with `awaiting review`, reconciled `events` and `metrics`, and matching `initial.json` and `replay.json` for the exact `awaiting-review/files.json` bytes. Metrics count dispatch attempts before fetch, HTTP statuses, selected connection errors, fixed response failure categories and numeric token usage. Input includes cached tokens. An interrupted dispatch may have no recorded answer. Preserve uncertainty rather than assuming zero cost. Missing evidence blocks delivery. Review the candidate independently before any [approved delivery](../../skills/next-shift/references/delivery.md).
