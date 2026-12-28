# Pi host checks

Use this playbook when Pi would supervise workers. A direct, attended repair needs no Code Mode call or child process. For unattended work, apply the [core agreement and recovery rules](../SKILL.md). These checks describe evidence to look for, not permission to install extensions, inject faults or start a trial.

## Identify the actual supervisor

Name the Pi parent session that will stay alive and the approved mechanism it uses to monitor each attempt. Check that the effective tool set includes the tools the policy needs. If the only recovery step is for a person to reopen Pi, the host does not meet the unattended requirement.

A tested arrangement used one fixed Code Mode call in a separate Pi parent. The script made the restart decisions. A temporary launcher started one worker per attempt, enforced scoped file operations and returned the direct process result. The worker could list, read, request exact edits and request a public test. It had no shell. Separate checks ran on a fresh copy.

**This skill does not include that launcher.** The test used Pi 1.12.0, a scripted parent provider and live coding workers. The parent had Bash access. Do not treat a model-generated script with unrestricted Bash as a protected supervisor.

## Before recommending unattended execution

Ask for evidence from the intended configuration. Record each missing control as a blocker.

1. **Authority:** The host protects the reviewed policy and agreement, not just the worker prompt. Workers and their subprocesses cannot rewrite controls, inspect credentials, reach sibling workspaces or alter the verifier. A different working directory does not establish this.
2. **Cancellation:** The owner's actual stop action records intent before signaling. The supervisor checks it again before replacement. An unavailable channel prevents a restart. A shell status of 137 can also mean an ordinary exit. Even a confirmed signal does not prove a crash.
3. **Limits:** Verify the parent, tools, workers, native retries and any reviewer share the agreed deadline and allowances. Account for requests in flight. A Code Mode timeout bounds the call, not prior effects or provider charges.
4. **Ownership:** Identify each attempt and confirm its process and descendants are no longer writing. Compare the full stopped file set with the protected record. Never assume that a failed script rolled back a tool call.
5. **Continuation:** For a small local repair, restore reconciled files in a fresh workspace only when authorized. If using Pi Subagents checkpoints, match the exact session, mission and task, and revalidate reused outputs. RPC reopen can automatically run work before a new prompt. Inspect inert records first.
6. **Verification:** Require the worker's terminal result and independent checks on the captured candidate. Inspect any required mission acceptance reports separately. A completed workflow can still have a waiting mission.

## Distinguish the stop cases

In a local test, four initial workers ended with the same signal. Only the first was eligible for replacement.

| Observation | Decision |
|---|---|
| Active authority, one recorded edit, old writer gone, snapshot matches | Restore the file set once under the remaining allowance. Recheck the full task. |
| Same point, but a stop was recorded | Preserve the evidence without accepting the partial edit. Do not restart. |
| Deadline expired during a request | Stop local work. Report unconfirmed remote usage. |
| Permission revoked before applying an edit | Refuse the edit and the restart. |

The recovered worker's first public check passed before it made another edit. Two independent cases still failed on that checkpoint. Use it as progress, not as a completed repair.

The test injected stops at known boundaries. It did not establish that an owner's terminal shortcut records cancellation, that a disconnected control channel is safe, or that a supervisor survives application exit. Without evidence for the required controls, return the proposed agreement and explain the gap.
