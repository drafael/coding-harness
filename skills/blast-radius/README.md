# Blast-radius skill

Use `blast-radius` to find out what a specific change could break beyond the edited files. It follows the change to affected callers and checks the assumptions behind the assessment.

## Activation

On hosts that support automatic selection, ask about the impact of a specific change in plain language. You can also invoke the skill directly. In Pi:

```text
/skill:blast-radius Analyze HEAD~1..HEAD.
```

Accepted targets include uncommitted or staged changes, commits, commit ranges, branch comparisons, and locally available patches or PR refs. The skill does not analyze a purely hypothetical future change.

Examples:

- “What could the staged changes break?”
- “Which consumers depend on the field removed in this patch?”
- “Is the migration in `main...feature/orders-schema` compatible with older writers?”
- “Can the previous release read the data this change writes if we roll back?”

A request to review, explain, fix, or refactor code does not by itself request a blast-radius analysis. A reference to a remote PR does not grant permission to fetch it.

## What to expect

The skill identifies what changed and who depends on the previous behavior. It checks the most consequential assumptions using focused tests or a temporary reproduction. It distinguishes a confirmed problem from a risk that still needs evidence.

For example, a producer might rename a field without updating a consumer. A passing producer test does not establish that the old consumer can read the new payload. The analysis should identify the affected reader, show what it checked, and say what remains unknown.

Name the target precisely. A staged change excludes unstaged corrections. If the requested version cannot be tested safely, the answer should explain the gap rather than substitute an unrelated test result.

The skill preserves existing work and removes only temporary resources it creates. Persistent tests and fixes require separate approval.

## Optional integrations

The skill can reuse existing investigations, design constraints, and behavior checks. It can ask `arena` to challenge a key assumption or use `verify-and-show-evidence` for a focused runtime check. If those skills are unavailable, it works from local evidence.

An integration grants no additional access. Infrastructure startup, downloads, and network operations require explicit authorization. Delegation also requires authorization, even when the host supports parallel reviewers.

## Access and privacy

Evidence stays local by default. Remote PRs, dependency sources, services, and running environments are accessed only when the user explicitly requests it and the boundary permits it. Secrets, sensitive personal data, and unrelated proprietary content are redacted from output.

## Boundaries

- [code-review](../code-review/SKILL.md) identifies defects and risks in a diff.
- `blast-radius` traces the consequences of a specific change for other callers or systems when requested.
- `explain-code` owns ordinary current-code walkthroughs.
- [clarify](../clarify/SKILL.md) investigates a mismatch or a past decision.
- [debug-error](../debug-error/SKILL.md) diagnoses and fixes observed failures.
- [brainstorm](../brainstorm/SKILL.md) explores possible future changes.

The [analysis workflow](SKILL.md) does not authorize fixes, refactoring, documentation edits, or commits.

## Origin and license

This local, vendor-neutral adaptation is inspired by [Cursor pstack `blast-radius`](https://github.com/cursor/plugins/blob/fd6dd6f7276956a532bb78a748a8d2818b6eb5f4/pstack/skills/blast-radius/SKILL.md), written by Lauren Tan.

The upstream skill is distributed under the MIT License. See `LICENSE` for the retained notice.
