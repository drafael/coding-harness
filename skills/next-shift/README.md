# Next shift

Hand over a bounded coding assignment and get a local change, evidence and a decision to make. Start with one repair while you're available.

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

Review the proposed base, scope, tools, checks, limits and stop procedure. If something changes, review the replacement agreement before approving it. You can decline without starting a worker.

For a longer assignment, request a plan first:

```text
/next-shift Plan a two-week migration in daily shifts. Identify
independent tasks, shared checks and where you need my review.
Tell me which recovery controls are missing. Don't start work.
```

A shift ends at its approved deadline. The skill doesn't schedule future sessions, keep the workstation awake or install a supervisor. If your host can't enforce the requested limits or recover interrupted work automatically, the agent must decline unattended execution. An attended alternative requires your approval.

## What to expect at handover

For example, **Awaiting review**: only `cap.py` changed. The original failed the range check. The same local candidate passed the independent checks and a fresh replay. Review the diff before accepting it.

For interrupted work, ask for the last confirmed effect, what remains uncertain and whether any process is still active. Use the agreed stop channel to cancel. Closing a terminal may look like a crash to a supervisor.

See the [skill instructions](SKILL.md) for the agreement and recovery rules. For host-specific checks and limitations, see [Pi](references/pi.md) or [Claude Code](references/claude.md).

## Credits

Created by [Denys Rafael (@drafael)](https://github.com/drafael) for [coding-harness](https://github.com/drafael/coding-harness). [MIT License](LICENSE).
