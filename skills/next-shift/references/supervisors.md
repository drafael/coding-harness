# Select a supervisor

Select by **worker**, not by where the owner typed `next-shift`. For example, a Codex caller can prepare a Pi rehearsal if the owner requests Pi. Never switch a live assignment to a rehearsal or change workers to get past a failed readiness check.

## Discover without starting work

1. Identify the requested worker and mode. For direct attended work, skip discovery. For a separately qualified host, check its own approved location and evidence against the [readiness rules](../SKILL.md#check-readiness-and-ask-for-approval).
2. For the optional examples, resolve the **installed skill directory** through symlinks. From `skills/next-shift/` in a trusted coding-harness checkout, use `../../supervisors/`. Alternatively, use an explicitly trusted installation path. A copied skill may have no examples. Never search the task repository, import a module or execute a discovered file to decide whether to trust it.
3. Look for `README.md` and `supervisor.ts` in the matching directory below. Check the local instructions, runtime and version evidence. A name match isn't qualification. During planning, use read-only evidence; don't start workers, tests or services. If you can't establish readiness, report **Blocked** and the missing prerequisite.

| Worker | Directory | Bundled capability on macOS with Node.js 26 |
|---|---|---|
| Pi 1.12.0 | `next-shift-pi` | Scripted text assignments via `launch.ts`, `offline.ts` and `worker.ts` |
| Codex CLI 0.180.0 | `next-shift-codex` | Offline App Server tests only |
| OpenCode 2.6.7 | `next-shift-opencode` | Offline managed-service tests only |
| Claude Code 2.1.358 | `next-shift-claude` | Offline print-mode tests only |
| GitHub Copilot CLI 1.0.129 | `next-shift-copilot` | Offline ACP tests only |

Report the resolved location, worker version, supported mode and whether it meets the request. No bundled example qualifies live unattended execution. Don't use `tests/qualify.ts` as a launcher, forward fixture traffic, install anything or read credentials. If a required component is missing, offer an attended alternative without starting it.

## Run a Pi offline rehearsal

The caller performs these steps. The owner invokes the skill normally. This route uses a real Pi worker with scripted replies, no live model and no project code. Use only synthetic text with an independently known exact result. It cannot run a build, judge an open-ended repair or publish a candidate.

1. **Prepare.** Follow the [Pi checks](pi.md). Identify the trusted Node.js and Pi installation, `/usr/bin/sandbox-exec`, the launcher revision, a new path directly under `/private/tmp`, an absolute deadline and the process that will stay alive. Agree on the fixed files, scripted replacements, independent expectations, limits, stop channel and local evidence. Ask once for approval, including permission to create the private inputs and run the offline checks. For a plan, stop here.
2. **Check after approval.** Prepare `task.json` outside the project as described in the launcher's README. Derive the expected result from the agreement, not from the proposal. Set `PI_PACKAGE` to the approved absolute package directory. From the trusted `next-shift-pi` directory, run `node launch.ts check "$run" < "$task"`, where `run` is the agreed unused directory and `task` is the private input path. Require success and one SHA-256 digest. Compare the inputs with the agreement and retain that digest as `digest`. It identifies inputs, not consent.
3. **Launch once.** Recheck stop state, time, authority and limits. Run `node launch.ts run "$run" "$digest" < "$task"` under the agreed surviving host. Don't regenerate a digest to bypass a mismatch. Don't run a second launcher to recover an interrupted run. The parent handles the permitted replacement and retry.
4. **Stop.** Before launch, cancel dispatch. During execution, rename `active` to `stop-requested` in the agreed run directory, or signal the launcher with `SIGTERM`. Never kill the worker to cancel. Report **stop requested** until closure is confirmed. If the rename fails, reconcile the state; don't assume the stop won.
5. **Hand over.** Confirm closure and match `input.sha256` to the checked digest. Require `closed.json` with outcome `awaiting review`, passing `initial.json` and `replay.json` matching the SHA-256 of `awaiting-review/files.json`, and the exact agreed file contents. Compare attempts and requests in the receipt and events with the approved limits. On failure or uncertainty, preserve evidence and hold. Label success **offline rehearsal** and keep it separate from live work and PR or MR delivery.
