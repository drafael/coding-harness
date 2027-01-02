# Next shift

Approve the scope, limits and permissions up front. The agent works within that agreement and returns a local change, a draft pull request (PR) on GitHub or a draft merge request (MR) on GitLab for your review. You can accept it, request changes or decline. Expect an earlier question only if the agent is blocked or needs a decision the agreement doesn't cover.

You can plan assignments and do attended work on any harness listed below. **Unattended work requires a separately qualified supervisor.** Installing the skill alone doesn't provide automatic recovery or enforce execution limits.

## Usage

Invoke the skill explicitly:

- Claude Code or GitHub Copilot CLI: `/next-shift`
- OpenCode v2: `@next-shift`
- Codex CLI: `$next-shift`
- Pi: `/skill:next-shift`

For example:

```text
/next-shift Prepare one attended repair. cap(-1) should return 0,
cap(8) should return 4, and values in range must stay unchanged.
Only cap.py may change. Keep the result local. Show me the
agreement and any missing decisions before editing.
```

The agent proposes defaults for the base, scope, tools, checks, costs, limits and stop procedure. You can amend or decline the proposal before work starts. Local delivery is the default. Accepting a local change doesn't publish it.

For a longer assignment, request a plan first:

```text
/next-shift Plan a two-week migration in daily shifts. Identify
independent tasks, shared checks and where you need my review.
Tell me which recovery controls are missing. Don't start work.
```

A shift ends at its approved deadline. The skill doesn't schedule future sessions, keep the workstation awake or install a supervisor. If your host can't enforce the requested limits or recover interrupted work automatically, the agent must decline unattended execution. An attended alternative requires your approval.

## Try supervised recovery offline

```text
/skill:next-shift Prepare an offline Pi rehearsal with synthetic text.
Change the label “Draft” to “Ready”. Keep the result local, use no
account or network, and show me the stop procedure before I approve.
```

Use the invocation for your chat harness. The agent checks for the requested worker’s supervisor and proposes the assignment. After approval, the agent can run the [Pi offline launcher](references/supervisors.md#run-a-pi-offline-rehearsal) with a scripted proposal and an independent expected result. You don't need to write a launcher. This rehearses the handoff, not a model solving a coding task.

## Request a live Pi repair

```text
/skill:next-shift Prepare a live Pi repair for mergeWindows.mjs.
Merge touching intervals without losing the end of a containing
interval. Keep the result local. Propose the checks, subscription
use, limits and stop procedure. Wait for approval.
```

All five optional supervisors have offline checks on macOS and Linux. Native Windows is unsupported; WSL2 needs separate qualification. Check the [supervisor requirements](references/supervisors.md#discover-without-starting-work) before selecting a host.

The experimental [live Pi route](references/supervisors.md#run-a-live-pi-repair) supports one standalone JavaScript function or one Java file in a trusted single-module Maven project on macOS. The caller prepares the snapshot, known-good control and independent cases. The model sees the task and approved files, not the control or private cases. A successful run returns a local candidate, not a commit.

For Java, name the failing JUnit method and the allowed change. For example:

```text
/skill:next-shift Prepare a live Pi repair for AudioTest#providerFailure.
Only edit the test. It sometimes fails when temporary audio cleanup
finishes late. Verify that it still fails if cleanup never happens.
Propose offline Maven checks and draft PR delivery for approval.
```

The experimental [Codex CLI](references/supervisors.md#run-a-live-codex-assignment), [OpenCode](references/supervisors.md#run-a-live-opencode-assignment) and [Copilot CLI](references/supervisors.md#run-a-live-copilot-cli-assignment) launchers each support one standalone JavaScript function on macOS, not Maven. All three use an approved ChatGPT subscription. Claude Code has offline tests only. A skill-only installation still works for planning and attended work.

## Example: from agreement to merge

On GitHub, ask for a draft PR:

```text
/next-shift Prepare a draft PR for this repository. Reduce the five
settings reads per Read Aloud check to at most two. Don't cache
settings. Include all permissions, CI handling and recommended
defaults in one proposal. Wait for my approval before starting.
```

On GitLab, replace the first sentence with “Prepare a draft MR targeting `main` and report the pipeline status.” The same two decisions apply:

1. **Approve the agreement.** Review the proposed worktree, tests, resource limits and delivery permissions. For example, allow your trusted agent (the caller) to create a worktree, fix in-scope defects, commit, push the task branch and open a draft against `main`. Agree that “ship it” after review authorizes merging that revision, then synchronizing `main` and cleaning up locally once CI passes.
2. **Decide after review.** Check the linked PR or MR, the commit, before-and-after read counts, test and replay results, CI status, costs and limitations. If you request an in-scope test for switching providers, the caller adds it, repeats verification and returns the revised change for review. If you decline, the work stays available. To accept the reviewed revision, reply “ship it” on the agreed channel.

After acceptance, the caller checks the revision and CI, merges, verifies the resulting commit and waits for its checks. On success, the caller fast-forwards the clean local default branch and removes the merged local task branch and worktree. The remote branch stays. If CI fails, cleanup waits.

“LGTM” and “approved, go” can mean the same thing if you agree up front. None of these phrases grants blanket permission. See [PR and MR delivery](references/delivery.md) for the exact checks.

## Interruptions

For interrupted work, ask for the last confirmed effect, what remains uncertain and whether any process is still active. Use the agreed stop channel to cancel. Closing a terminal may look like a crash to a supervisor.

See the [skill instructions](SKILL.md) for the agreement and recovery rules. For host-specific checks and limitations, see [Pi](references/pi.md) or [Claude Code](references/claude.md).

## Credits

Created by [Denys Rafael (@drafael)](https://github.com/drafael) for [coding-harness](https://github.com/drafael/coding-harness). [MIT License](LICENSE).
