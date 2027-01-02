# Run one live OpenCode assignment

These instructions cover the qualified **macOS** route. [Linux setup and limits](../README.md) cover offline checks with synthetic credentials. Do not treat a Linux rehearsal as live-provider qualification.

**Experimental.** Use [live.ts](live.ts) for one standalone `.mjs` default export that takes and returns a JSON value. One live assignment passed 23 checks twice. Recovery, retry and cancellation were tested against synthetic responses, not by interrupting the subscription.

**`run` sends the approved task to GPT-6.2 Sol at medium effort and consumes ChatGPT subscription quota.** A digest or a passing preflight is not authorization. For a rehearsal without credentials, use the [offline tests](README.md#run-the-offline-checks).

## Agree before starting

- Require a trusted, stable checkout on macOS, `/usr/bin/sandbox-exec`, Node.js 26 and native OpenCode 2.6.7 outside `/Users`. The Node parent must survive. Don't use an existing service. Recheck the pins and isolation after any change.
- Agree on the prompt, visible files, one editable file, independent controls and cases, private run location, deadline, request limit, stop channel and delivery. Keep secrets, known-good code and hidden cases out of the visible files and prompt. Use trusted source only. Isolation does not make a hostile project or dishonest test result safe.
- Approve the existing Codex ChatGPT login, one network-disabled preflight admission and live DNS and HTTPS for the isolated [subscription reader](subscription.ts). Only the reader reads the credential. It checks the selected account and requires expiry more than five minutes past the agreed deadline. No sign-in, refresh, API-key fallback or model substitution.
- Count all admissions, including corrections, retries and recovery. Allow at most one replacement after confirmed service or session loss and one cumulative transient retry. These limits are not a monetary cap. A failed private check, invalid response or uncertain shutdown blocks delivery.

## How the service and reader interact

OpenCode runs `serve --service` with a private home, native tools disabled and outbound connections restricted to the authenticated loopback gateway. The parent checks the service, session, model, pending user prompt and checkpoint before admitting a request. It sends the reader only the matched prompt, including the current snapshot, version, editable keys and public feedback. It never forwards local headers, system messages, the service transcript or offline fixture traffic.

The reader constructs one streaming POST per dispatch to `https://chatgpt.com/backend-api/codex/responses`, without redirects. The OS allows DNS and TCP 443; the reviewed code enforces the destination. A valid event stream can omit `Content-Type`. The reader rejects a conflicting type and requires matching creation and completion IDs, the requested model, one completed assistant text and consistent token usage. Only the proposal text returns to OpenCode. HTTP 429, 502, 503, 504 or selected pre-header connection failures can use the [native retry](README.md#how-recovery-works). A truncated stream or reader timeout is not a retry.

After a matching successful turn, the parent applies a versioned complete-file proposal. It runs the public cases automatically. Failed public case IDs can prompt a correction within the same limits. Once public checks pass, the parent shuts down the service and checks all cases twice on the same bytes in fresh offline processes. The worker has no shell, project or Git access.

## Prepare private JSON

After approval, set `OPENCODE_BIN` to the native executable and `CODEX_AUTH` to the canonical path of the owner-only, single-link Codex `auth.json`. Pass paths, not token values. Use simple absolute paths with letters, digits, slashes, dots, underscores and hyphens. Save the assignment outside the checkout and run directory. Replace `0` with the approved UTC deadline in Unix milliseconds.

```json
{
  "mode": "opencode-live",
  "prompt": "Repair floor.mjs. Replace negative numbers with zero and preserve other numbers.",
  "files": { "floor.mjs": "export default n => n;" },
  "editable": "floor.mjs",
  "control": "export default n => Math.max(0, n);",
  "cases": [
    { "id": "negative", "public": true, "input": -2, "expected": 0 },
    { "id": "fraction", "public": false, "input": -0.25, "expected": 0 },
    { "id": "positive", "public": false, "input": 3, "expected": 3 }
  ],
  "deadline": 0, "requests": 10
}
```

File keys are snapshot names, not paths. Use unique case IDs. The baseline must fail at least one public and one private case for the intended reasons. The control must pass all cases. Each case has five seconds. Comparison uses exact `JSON.stringify` output, including object key order.

## Check, preflight and run once

From this directory, use a minimal trusted environment with the two exported paths. Set `task` to the private input and `root` to an unused directory name directly under `/private/tmp`. Don't create it yourself.

1. Run `node live.ts check "$root" < "$task"`. Compare the pins with the agreement. Set `digest` to the returned digest. This reads credential metadata only and starts no service.
2. Run `node live.ts preflight "$root" "$digest" < "$task"`. Confirm the defects in `preflight/controls.json`. The reader validates the first request without external networking. The parent deliberately refuses it, so `preflight/closed.json` says `provider failure`. Require a successful exit and `preflight.json` with the matching digest, one admission and zero dispatches. Preflight has 90 seconds.
3. Recheck authority, time, baseline and stop state. Run `node live.ts run "$root" "$digest" < "$task"` once. The phase ends at the earlier of the agreed deadline and 20 minutes from launch. Each reader has at most 120 seconds. Never recreate a run to reset an allowance.

To stop, signal the launcher with `SIGTERM` or rename the current phase's `active` directory to `stop-requested`. Killing the service can trigger recovery. Confirm shutdown before reporting a stop. A detached service can survive parent loss. Cancellation cannot undo a request.

Require a successful exit, `run/receipt.json` and `run/closed.json` with `awaiting review`, matching `initial.json` and `replay.json`, and the exact retained `awaiting-review/files.json` bytes. Reconcile `events` and `metrics` against the request limit. An interrupted admission may have no dispatch or only a partial response. Preserve the recorded status and uncertainty about usage. Input includes cached tokens. Missing evidence blocks delivery. Review the candidate independently before any [approved delivery](../../skills/next-shift/references/delivery.md).
