# Run one live Pi repair

These instructions cover the qualified **macOS** route. [Linux setup and limits](../README.md) cover offline checks with synthetic credentials. Do not treat a Linux rehearsal as live-provider qualification.

[The launcher](live.ts) accepts a fixed text snapshot and checks one editable file. Choose a standalone [JavaScript function](#javascript) or a focused [Java/Maven repair](#java-and-maven). Use only trusted projects. Neither route provides a sandbox for hostile software.

**`run` sends approved input to a live model and consumes subscription quota.** For a simulation, use the [offline launcher](README.md#launch-a-scripted-assignment) instead. The caller authenticates owner approval and stays responsible for the baseline, costs, stop decision and [delivery](../../skills/next-shift/references/delivery.md). Neither a digest nor successful preflight grants permission.

## Before approval

- Require a trusted, stable checkout, macOS with `/usr/bin/sandbox-exec`, Node.js 26 and the reviewed Pi 1.12.0 installation. Identify the trusted Node.js process that will survive worker loss. Parent or workstation loss is not covered.
- Agree on `openai-codex/gpt-6.2-sol`, medium effort, the existing subscription, the exact prompt and model-visible files. Don't put secrets in these inputs. The prompt travels as a process argument. The worker can request `repo_list`, `repo_read`, `repo_edit` and `repo_test`. It has no shell, Git or publishing credentials.
- Approve DNS and HTTPS for the SDK worker only. The macOS profile allows DNS and TCP port 443, **not a hostname allowlist**. The pinned SDK uses SSE. Its [fetch guard](sdk.ts) requires a prior admission, the selected bearer token, the approved model and effort, and a POST to `https://chatgpt.com/backend-api/codex/responses` without redirects. This assumes trusted SDK code. Don't use it if independent network-level destination enforcement is required.
- Agree on the absolute UTC deadline, request allowance, per-attempt limits, private working location and cancellation procedure. Include one extra preflight admission with no provider request. A request limit isn't a monetary cap. No refresh, API-key fallback or automatic extension is available.

## Prepare private inputs

After approval, set `PI_PACKAGE` to the absolute `node_modules/@earendil-works/pi-coding-agent` package directory and `PI_AUTH` to the canonical path of the approved private Pi credential file. Export only paths, never tokens. Use an owner-only file with one link. Only the SDK reads its selected `openai-codex` OAuth entry and then drops read permission. Expiry must exceed the assignment deadline by more than five minutes.

Set `root` to an unused path directly under `/private/tmp` with letters, digits, dots, underscores or hyphens. Set `task` to a protected JSON file outside the checkout and run directory. Use the assignment shape below, replacing `0` with the approved deadline in Unix milliseconds. Use unique case IDs without whitespace. Keep the known-good `control` and private cases out of `files` and `prompt`. Define independent expectations before dispatch. The worker gets only failed public IDs as test feedback, not raw build output.

### JavaScript

The default export of one standalone `.mjs` file takes and returns one JSON value. Each case runs in a fresh Node.js process.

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

`files` keys are snapshot names, not filesystem destinations. The launcher compares exact `JSON.stringify` output, including object key order. Each JavaScript case has five seconds.

### Java and Maven

Use the same `pi-live` format and commands. Add `maven` and replace the prompt, files, editable key, control and cases for the project. The [Maven checker](maven.ts) runs one ordinary, non-parameterized JUnit method in a fresh offline build for each case. It does not accept a shell command or arbitrary Maven flags.

1. Prepare a private, clean export of one trusted module containing only `pom.xml`, `src/` and optional `.mvn/`. No symlinks, previous outputs or secrets. Review the build, Maven configuration, dependencies, test code and case changes before execution. A POM or plugin can run code.
2. Use canonical absolute paths to the export, JDK 21 home, Apache Maven 3.10.3 distribution and an already populated local repository. Use separate, stable paths outside the run directory. Maven must work offline without settings or credentials. The launcher hashes all four trees, including the entire cache. Changes invalidate the digest.
3. Set `editable` to one existing `src/main/java/…java` or `src/test/java/…java` path relative to the export. Include that key with its exact UTF-8 text in `files`. Add only approved read-only context to `files`; the rest of the export stays with the checker. `control` is the complete known-good replacement for the editable file.
4. Define `maven` and `cases` as in this fragment. Here `CapTest.lower` checks that a negative input becomes zero. The third case deliberately gives the test a positive input to confirm that the assertion still detects a discrepancy.

```json
{
  "maven": {
    "project": "/private/tmp/approved/project",
    "javaHome": "/path/to/jdk/Contents/Home",
    "mavenHome": "/path/to/apache-maven-3.10.3",
    "repository": "/path/to/offline/repository",
    "test": "example.CapTest#lower"
  },
  "cases": [
    { "id": "normal", "public": true, "input": null, "expected": "pass" },
    { "id": "another-negative", "public": false, "input": { "file": "src/test/java/example/CapTest.java", "oldText": "cap(-1)", "newText": "cap(-3)" }, "expected": "pass" },
    { "id": "contrast", "public": false, "input": { "file": "src/test/java/example/CapTest.java", "oldText": "cap(-1)", "newText": "cap(1)" }, "expected": { "assertion": "lower bound" } }
  ]
}
```

`null` uses the unmodified project apart from the candidate. A case can instead replace one unique text match in another Java file, only in that fresh build. `assertion` matches a nonempty substring of the XML-encoded failure message for `AssertionError` or `AssertionFailedError`. Choose a distinctive marker and confirm the failure site independently. The checker requires a successful Maven process and reads the default Surefire 3.5.6 XML report for that exact class and method. A successful build alone is insufficient: `maven.test.failure.ignore` lets the checker grade expected assertion failures. Missing, skipped, errored or unexpected tests block delivery.

The macOS profile denies networking, limits executable paths, allows reads of the toolchain and cache, and confines writes to the disposable build and `/dev/null`. The test JVM shares the build directory and can affect its reports. Review the retained diff and run the project's broader checks separately before publication. Allow 120 seconds per build and up to 20 minutes for Maven preflight, subject to the absolute deadline. Compilation or infrastructure failure, timeout or uncertain shutdown stops the task.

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
