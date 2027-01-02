# Run one live Copilot CLI assignment

These instructions cover the qualified **macOS** route. [Linux setup and limits](../README.md) cover offline checks with synthetic credentials. Do not treat a Linux rehearsal as live-provider qualification.

**Experimental.** Use [live.ts](live.ts) for one standalone `.mjs` default export that takes and returns a JSON value. GitHub Copilot CLI runs the Agent Client Protocol (ACP) session. It does not supply the model subscription.

**`run` sends the approved task to GPT-6.2 Sol at medium effort and consumes ChatGPT subscription quota, not GitHub Copilot credits.** A digest or a passing preflight is not authorization. For a rehearsal without real credentials, use the [offline tests](README.md#run-the-offline-checks).

## Agree before starting

- Require a trusted, stable checkout on macOS with `/usr/bin/sandbox-exec`, Node.js 26 and the native Copilot CLI 1.0.129 executable outside `/Users`. Check the binary version, not the npm package version. The trusted Node parent must survive. Recheck pins and isolation after changes.
- Agree on the prompt, visible files, one editable file, known-good control, public and private checks, private run location, deadline, request limit, stop channel and delivery. Keep secrets, controls and hidden cases out of the visible files and prompt. Use trusted source only. Isolation doesn't make hostile code or dishonest test results safe.
- Approve the existing Codex ChatGPT login, one preflight admission without external dispatch and live DNS and HTTPS for the isolated [subscription reader](subscription.ts). Only the reader reads the credential. It checks the selected account and requires expiry more than five minutes past the deadline. No sign-in, refresh, API-key fallback or model substitution.
- Count all admissions, including corrections, retries and recovery. Allow one replacement after confirmed worker or session loss and one cumulative transient retry. The limits aren't a monetary cap. A failed private check, invalid response or uncertain shutdown blocks delivery.

## What the worker can do

The parent starts a [fresh ACP session](README.md#why-use-a-fresh-session) with native tools and built-in MCP servers disabled. The worker has a private home and can connect only to the authenticated loopback gateway. It gets no subscription or publishing credentials. The parent checks the requested model and matches the user message to its current prompt before admitting a request.

The reader sends only the approved prompt with the snapshot, version, editable keys and public feedback, plus fixed output instructions. It doesn't relay Copilot's timestamp, transcript, system messages or headers. Each dispatch sends one streaming POST to `https://chatgpt.com/backend-api/codex/responses` with redirects disabled. The OS permits DNS and TCP 443; the reviewed reader enforces the destination.

A valid stream can omit `Content-Type`. The reader rejects a conflicting type and requires matching creation and completion IDs, the requested model, one completed assistant text and consistent usage. Only the proposal text returns to Copilot. HTTP 429, 502, 503, 504 or selected pre-header connection errors can spend the same native retry. A truncated stream or a reader timeout stops the run.

The parent accepts a versioned complete-file proposal only after matching the ACP session, request, assistant text and `end_turn`. It runs public checks automatically. Failed public case IDs can prompt another proposal within the same limits. After public checks pass, the parent requires `session/close`, a clean exit and process-group closure before verifying all cases twice in fresh offline processes. Never use Autopilot or `--resume` to recover this assignment.

## Prepare private JSON

After approval, set `COPILOT_BIN` to the native executable and `CODEX_AUTH` to the canonical path of the owner-only, single-link Codex `auth.json`. Pass paths, not tokens. Use simple absolute paths with letters, digits, slashes, dots, underscores and hyphens. Save the assignment outside the checkout and run directory. Replace `0` with the approved UTC deadline in Unix milliseconds.

```json
{
  "mode": "copilot-live",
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

File keys are snapshot names, not paths. Use unique case IDs. Confirm the baseline fails at least one public and one private case for the intended reasons and the control passes every case. Each case has five seconds. Comparison uses exact `JSON.stringify` output, including object key order.

## Check, preflight and run once

From this directory, use a minimal trusted environment with the two exported paths. Set `task` to the private input and `root` to an unused directory name directly under `/private/tmp`. Don't create it yourself.

1. Run `node live.ts check "$root" < "$task"`. Compare the pins with the agreement and set `digest` to the returned digest. This reads credential metadata only and starts no worker.
2. Run `node live.ts preflight "$root" "$digest" < "$task"`. Check `preflight/controls.json` for the expected defects. The reader validates the first request without external networking. The parent deliberately refuses it, so `preflight/closed.json` says `provider failure`. Require a successful exit and `preflight.json` with the matching digest, one admission and zero dispatches. Preflight has 90 seconds.
3. Recheck authority, time, baseline and stop state. Run `node live.ts run "$root" "$digest" < "$task"` once. The phase ends at the earlier of the agreed deadline and 20 minutes from launch. Each reader has at most 120 seconds. Never recreate a run to reset an allowance.

To stop, signal the launcher with `SIGTERM` or rename the current phase's `active` directory to `stop-requested`. **Don't signal Copilot directly.** A worker exit can trigger recovery. Confirm shutdown before reporting a stop. Cancellation cannot undo completed requests.

Require a successful exit, `run/receipt.json` and `run/closed.json` with `awaiting review`, matching `initial.json` and `replay.json`, and the exact retained `awaiting-review/files.json` bytes. Reconcile `events` and `metrics` against the request limit. An interrupted admission may have no dispatch or only a partial response. Report unknown usage as unknown. Input includes cached tokens. Missing evidence blocks delivery. Review the candidate independently before any [approved delivery](../../skills/next-shift/references/delivery.md).
