# Claude Code host checks

Apply the [core agreement and recovery rules](../SKILL.md). **Block unattended work unless the intended host demonstrates every required control.** A running replacement does not prove the task continued. This reference does not authorize trials, workspace trust, sign-in or subscription use.

## Identify the launch path

- **Background session:** Identify the surviving [supervisor](https://code.claude.com/docs/en/agent-view#the-supervisor-process). A session dispatched with `claude --bg` can restart after a crash. Killing a session moved to the background with `/background` can instead mark it stopped. Do not assume the two paths behave alike.
- **Print or SDK:** Identify who relaunches the client. [`CLAUDE_CODE_RESUME_INTERRUPTED_TURN`](https://code.claude.com/docs/en/env-vars) can continue a saved turn when reopened. It cannot recover an instruction that was never saved. Read authorized records without attaching first: reopening can send a request without a new prompt.
- **Dynamic Workflow:** A [stalled agent](https://code.claude.com/docs/en/workflows#when-an-agent-stalls-and-restarts) can restart with earlier file edits still present. [Relaunching a workflow](https://code.claude.com/docs/en/workflows#resume-after-you-leave-the-session) is a separate action. Match the session, original run, script and inputs. Verify reused results and reconcile writes before repeating any step.

## Check what the host enforces

1. **Stop:** Record stop intent first. Use the agreed session-specific action, such as `claude stop <id>` for a confirmed background session. Verify that the stop action prevents replacement both during work and during a restart delay. A process signal alone can trigger a restart. Confirm worker and descendant closure separately from terminal or supervisor status.
2. **Limits:** Confirm the host can block excess requests, retries and replacements before dispatch, including during automatic restarts. `CLAUDE_CODE_MAX_RETRIES` alone is not an assignment budget. Account for auxiliary requests and check whether the retry watchdog can extend retries.
3. **Progress:** Match the actual worker, session and task to the protected checkpoint. Check the pending instruction, files and completed effects. Hold on missing or uncertain progress. Require independent verification and fresh replay before delivery.

## Evidence boundary

On macOS with Claude Code 2.1.358 and a simulated provider, a surviving supervisor resubmitted the interrupted task after worker loss. Two successive losses produced a third process but no further task request during observation. A retry occurred both before and after replacement. The tests used synthetic text, not a subscribed account or coding edits. They do not qualify unattended delivery.
