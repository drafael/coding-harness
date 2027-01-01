# Run one live Pi repair

[The launcher](live.ts) accepts a fixed text snapshot and checks one standalone `.mjs` file. Its default export takes one JSON value and returns a JSON value. Every case runs in a new Node.js process. This is not a repository-wide build runner or a sandbox for hostile projects.

**`run` sends approved input to a live model and consumes subscription quota.** For a simulation, use the [offline launcher](README.md#launch-a-scripted-assignment) instead. The caller authenticates owner approval and stays responsible for the baseline, costs, stop decision and [delivery](../../skills/next-shift/references/delivery.md). Neither a digest nor successful preflight grants permission.

## Before approval

- Require a trusted, stable checkout, macOS with `/usr/bin/sandbox-exec`, Node.js 26 and the reviewed Pi 1.12.0 installation. Identify the trusted Node.js process that will survive worker loss. Parent or workstation loss is not covered.
- Agree on `openai-codex/gpt-6.2-sol`, medium effort, the existing subscription, the exact prompt and model-visible files. Don't put secrets in these inputs. The prompt travels as a process argument. The worker can request `repo_list`, `repo_read`, `repo_edit` and `repo_test`. It has no shell, Git or publishing credentials.
- Approve DNS and HTTPS for the SDK worker only. The macOS profile allows DNS and TCP port 443, **not a hostname allowlist**. The pinned SDK uses SSE. Its [fetch guard](sdk.ts) requires a prior admission, the selected bearer token, the approved model and effort, and a POST to `https://chatgpt.com/backend-api/codex/responses` without redirects. This assumes trusted SDK code. Don't use it if independent network-level destination enforcement is required.
- Agree on the absolute UTC deadline, request allowance, per-attempt limits, private working location and cancellation procedure. Include one extra preflight admission with no provider request. A request limit isn't a monetary cap. No refresh, API-key fallback or automatic extension is available.

## Prepare private inputs

After approval, set `PI_PACKAGE` to the absolute `node_modules/@earendil-works/pi-coding-agent` package directory and `PI_AUTH` to the canonical path of the approved private Pi credential file. Export only paths, never tokens. Use an owner-only file with one link. Only the SDK reads its selected `openai-codex` OAuth entry and then drops read permission. Expiry must exceed the assignment deadline by more than five minutes.

Set `root` to an unused path directly under `/private/tmp` with letters, digits, dots, underscores or hyphens. Set `task` to a protected JSON file outside the checkout and run directory. Use this shape, replacing `0` with the approved deadline in Unix milliseconds:

```json
{
  "mode": "pi-live",
  "prompt": "Repair floor.mjs. Clamp negative numbers to zero. Preserve other values. Use repo_test before finishing.",
  "files": { "floor.mjs": "export default n => n;\n" },
  "editable": "floor.mjs",
  "control": "export default n => n < 0 ? 0 : n;\n",
  "cases": [
    { "id": "negative", "public": true, "input": -2, "expected": 0 },
    { "id": "fraction", "public": false, "input": -0.5, "expected": 0 },
    { "id": "positive", "public": false, "input": 3, "expected": 3 }
  ],
  "deadline": 0,
  "requests": 10,
  "attemptMs": 180000,
  "turns": 10,
  "tools": 15
}
```

`files` keys are snapshot names, not filesystem destinations. Keep the known-good `control` and hidden cases out of `files` and `prompt`. Define independent expectations before dispatch. The launcher compares exact `JSON.stringify` output, including object key order. Use unique case IDs without whitespace. Public feedback lists only failed public IDs. Each check has five seconds per case. Timeouts, unavailable checks and uncertain cleanup block delivery.

## Check, preflight and run

Use a clean caller environment. From the trusted supervisor directory, run each step separately and check its result before continuing.

1. `node live.ts check "$root" < "$task"` prints `digest` and runtime pins. Compare them with the approved versions, executable, dependency tree and source. Confirm the baseline and agreement independently. Set `digest` to the returned digest. Keep the same directory, input bytes, paths and runtime throughout.
2. `node live.ts preflight "$root" "$digest" < "$task"` creates the private root. With networking disabled for checks and the SDK, it requires the control to pass every case and the baseline to fail at least one public and one private case. Confirm the intended failures in `preflight/controls.json`. Expect launcher exit zero, SDK exit 72, outcome `hold`, one admission and zero dispatches. Require the matching `preflight.json`.
3. Recheck authority, stop state, workspace and remaining limits. `node live.ts run "$root" "$digest" < "$task"` starts one shift. The earlier of the absolute deadline and 20 minutes from launch applies. The [supervisor](supervisor.ts) permits one cumulative retry and at most one loss-only replacement. `requests` spans both attempts; `attemptMs`, `turns` and `tools` apply to each. Reserve one turn for the final response.

## Stop and inspect

Before dispatch, withhold the next command. During either phase, send `SIGTERM` to the launcher or rename `active` to `stop-requested` inside `$root/preflight` or `$root/run`. Don't signal the worker: a crash can trigger a replacement. If the rename fails, check whether retention already won. Check for surviving processes independently if a closure record is missing. Don't recreate the directory to bypass a hold.

Require launcher exit zero and all of the following under `$root/run` before review:

- `receipt.json` matches the checked digest and `closed.json` reports `awaiting review`. Reconcile attempts and requests with `events` and the numeric `attempt-*/metrics`. A dispatch records a send attempt, not proof of billing. Missing usage is unknown.
- `initial.json` and `replay.json` list the approved case IDs, no failures and the same SHA-256 as `awaiting-review/files.json`. The parent runs all cases twice on the captured candidate. The candidate never receives the expected results.
- The retained diff changes only the approved key and meets the full contract. Review behavior not exercised by the cases. The launcher does not modify the project, commit or publish anything.
