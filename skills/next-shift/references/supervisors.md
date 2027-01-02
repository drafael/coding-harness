# Select a supervisor

Select by **worker**, not by where the owner typed `next-shift`. For example, a Codex caller can prepare a Pi rehearsal if the owner requests Pi. Never switch a live assignment to a rehearsal or change workers to get past a failed readiness check.

## Discover without starting work

1. Identify the requested worker and mode. For direct attended work, skip discovery. For a separately qualified host, check its own approved location and evidence against the [readiness rules](../SKILL.md#check-readiness-and-ask-for-approval).
2. For the optional examples, resolve the **installed skill directory** through symlinks. From `skills/next-shift/` in a trusted coding-harness checkout, use `../../supervisors/`. Alternatively, use an explicitly trusted installation path. A copied skill may have no examples. Never search the task repository, import a module or execute a discovered file to decide whether to trust it.
3. Look for `README.md` and `supervisor.ts` in the matching directory below. Check the local instructions, runtime and version evidence. A name match isn't qualification. During planning, use read-only evidence; don't start workers, tests or services. If you can't establish readiness, report **Blocked** and the missing prerequisite.

Check `supervisors/platform.ts` and the platform requirements in `supervisors/README.md` alongside the selected directory. All five have offline checks on macOS and Linux; Linux also requires `supervisors/linux.py`. Only macOS has live evidence. Native Windows is unsupported. Treat WSL2 as a separate Linux environment requiring its own qualification.

| Worker | Directory | Bundled capability on macOS with Node.js 26 |
|---|---|---|
| Pi 1.12.0 | `next-shift-pi` | Live standalone JavaScript or focused Java/Maven repair via `live.ts` or scripted text rehearsal via `launch.ts` |
| Codex CLI 0.180.0 | `next-shift-codex` | Live standalone JavaScript via `live.ts` or offline App Server tests |
| OpenCode 2.6.7 | `next-shift-opencode` | Live standalone JavaScript via `live.ts` or offline managed-service tests |
| Claude Code 2.1.358 | `next-shift-claude` | Offline print-mode tests only |
| GitHub Copilot CLI 1.0.129 | `next-shift-copilot` | Live standalone JavaScript via `live.ts` or offline ACP tests |

Report the resolved location, worker version, supported mode and whether it meets the request. For Pi, require the selected launcher and `worker.ts`. Live execution also needs `sdk.ts` and `maven.ts`; rehearsals need `offline.ts`. Don't use `tests/qualify.ts` as a launcher, forward fixture traffic, install anything or inspect credentials. If a required component is missing, offer an attended alternative without starting it.

## Run a live Codex assignment

Require `live.ts` and `subscription.ts` in the trusted Codex supervisor directory. Read its `README.md` and `LIVE.md`. This route supports one standalone JavaScript default export with JSON inputs and outputs. Never forward offline fixture traffic.

1. Agree on the surviving parent, pinned native executable, selected ChatGPT subscription, GPT-6.2 Sol at medium effort, outbound access, approved inputs, checks, limits, stop channel and delivery. Include preflight and live execution in the same approval.
2. After approval, prepare the private `codex-live` JSON. Keep the control and hidden tests outside the worker snapshot. Use `live.ts check`, compare pins and run `live.ts preflight`. Require the expected defects, confirmed closure and zero provider dispatches. Recheck authority before `live.ts run` with the same bytes and digest.
3. To stop, signal the launcher or rename the current phase’s `active` directory to `stop-requested`. Confirm shutdown. Require matching receipts, cumulative accounting, independent checks and fresh replay on the retained bytes before [delivery](delivery.md). Never recreate an interrupted run or switch workers to bypass a hold.

## Run a live OpenCode assignment

Require `live.ts` and `subscription.ts` in the trusted OpenCode supervisor directory. Read its `README.md` and `LIVE.md`. This route uses a managed OpenCode service and the approved Codex ChatGPT login, not an existing OpenCode service or profile. It supports one standalone JavaScript default export with JSON inputs and outputs.

1. Agree on the surviving parent, pinned native executable, GPT-6.2 Sol at medium effort, subscription, network access, inputs, checks, limits, stop channel and delivery. Include preflight and live execution in the same approval.
2. After approval, prepare private `opencode-live` JSON. Keep controls and private cases outside the snapshot. The parent runs public checks after each complete-file proposal. Don't ask for tool calls or forward offline fixture requests.
3. Run `live.ts check`, compare pins, then run `live.ts preflight`. Require the expected defects, confirmed closure and zero external dispatches. Recheck authority before `live.ts run` with the same bytes and digest.
4. To stop, signal the launcher or rename the current phase’s `active` directory to `stop-requested`. Confirm closure, reconcile admissions (including interruptions), and require matching independent checks and replay on the retained bytes before [delivery](delivery.md). Never restart a claimed run to reset limits.

## Run a live Copilot CLI assignment

Require `live.ts` and `subscription.ts` in the trusted Copilot supervisor directory. Read its `README.md` and `LIVE.md`. Copilot CLI handles the ACP session. The isolated reader uses the approved Codex ChatGPT login, not GitHub Copilot credits. This route supports one standalone JavaScript default export with JSON inputs and outputs.

1. Agree on the surviving parent, native executable, GPT-6.2 Sol at medium effort, subscription, outbound access, inputs, checks, limits, stop channel and delivery. Include preflight and live execution in one approval.
2. After approval, prepare private `copilot-live` JSON. Keep the control and hidden cases outside the snapshot. The parent runs public checks after each complete-file proposal. Don't request tool calls or forward fixture traffic.
3. Run `live.ts check`, compare pins and run `live.ts preflight`. Require expected defects, confirmed closure and zero external dispatches. Recheck authority before `live.ts run` with the same bytes and digest.
4. To stop, signal the launcher or rename the current phase’s `active` directory to `stop-requested`. Never signal the worker to cancel. Require confirmed shutdown, reconciled admissions and matching independent checks and replay before [delivery](delivery.md). Never reuse a claimed directory or resume from Copilot history.

## Run a live Pi repair

Choose one standalone `.mjs` default export with JSON inputs and outputs, or one Java source or test file in a trusted single-module Maven project. For Java, require the documented JDK, Maven, offline cache, clean build snapshot and one selectable JUnit method. Review the build, plugins and case changes as executable code. Keep the private project separate from the files the model can read. No arbitrary commands or repository writes. For other projects, require a separately qualified host.

1. **Plan.** Follow the [Pi checks](pi.md) and read the trusted supervisor's `README.md` and `LIVE.md`. Name the surviving Node.js parent, runtime pins, selected subscription, model, effort, exact outbound access, snapshot, independent controls, limits and stop channel. Include the network-disabled preflight and live dispatch in one agreement. Plan only until the owner approves.
2. **Prepare and launch.** Outside the project, prepare the private assignment JSON from the approved baseline. Keep the known-good control and hidden cases out of the prompt and files. Run `live.ts check`, compare the pins and inputs with the agreement, then `live.ts preflight` and `live.ts run` with the same digest and bytes. Only the restricted SDK may read the selected credential. Require zero preflight dispatches. Check authority and remaining allowances before each step. Never recreate a run to reset limits.
3. **Stop.** Cancel pending dispatch. For a running phase, rename its `active` directory to `stop-requested` or signal the launcher with `SIGTERM`. Confirm shutdown before reporting completion. Never signal the worker as a stop request.
4. **Review.** Require a successful live receipt, closure, reconciled requests, independent results and fresh replay matching the retained bytes. Inspect the diff and check for untested behavior. Only the trusted caller can apply those bytes to an unchanged approved worktree and follow [delivery](delivery.md). Missing evidence, a changed baseline or an incomplete check blocks delivery.

## Run a Pi offline rehearsal

The caller performs these steps. The owner invokes the skill normally. This route uses a real Pi worker with scripted replies, no live model and no project code. Use only synthetic text with an independently known exact result. It cannot run a build, judge an open-ended repair or publish a candidate.

1. **Prepare.** Follow the [Pi checks](pi.md). Identify the trusted Node.js and Pi installation, the OS sandbox, the launcher revision, a new path directly under `/private/tmp` (macOS) or `/tmp` (Linux), an absolute deadline and the process that will stay alive. Agree on the fixed files, scripted replacements, independent expectations, limits, stop channel and local evidence. Ask once for approval, including permission to create the private inputs and run the offline checks. For a plan, stop here.
2. **Check after approval.** Prepare `task.json` outside the project as described in the launcher's README. Derive the expected result from the agreement, not from the proposal. Set `PI_PACKAGE` to the approved absolute package directory. From the trusted `next-shift-pi` directory, run `node launch.ts check "$run" < "$task"`, where `run` is the agreed unused directory and `task` is the private input path. Require success and one SHA-256 digest. Compare the inputs with the agreement and retain that digest as `digest`. It identifies inputs, not consent.
3. **Launch once.** Recheck stop state, time, authority and limits. Run `node launch.ts run "$run" "$digest" < "$task"` under the agreed surviving host. Don't regenerate a digest to bypass a mismatch. Don't run a second launcher to recover an interrupted run. The parent handles the permitted replacement and retry.
4. **Stop.** Before launch, cancel dispatch. During execution, rename `active` to `stop-requested` in the agreed run directory, or signal the launcher with `SIGTERM`. Never kill the worker to cancel. Report **stop requested** until closure is confirmed. If the rename fails, reconcile the state; don't assume the stop won.
5. **Hand over.** Confirm closure and match `input.sha256` to the checked digest. Require `closed.json` with outcome `awaiting review`, passing `initial.json` and `replay.json` matching the SHA-256 of `awaiting-review/files.json`, and the exact agreed file contents. Compare attempts and requests in the receipt and events with the approved limits. On failure or uncertainty, preserve evidence and hold. Label success **offline rehearsal** and keep it separate from live work and PR or MR delivery.
