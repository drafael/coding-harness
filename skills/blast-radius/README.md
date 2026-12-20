# Blast-radius skill

Use `blast-radius` to find out what a specific change could break beyond the edited files. It follows the change to affected callers and checks the assumptions behind the assessment.

## Activation

Manual only. Use the host's explicit skill-invocation mechanism. In Pi, provide a bounded local target:

```text
/skill:blast-radius Analyze HEAD~1..HEAD.
```

Accepted targets include uncommitted or staged changes, commits, commit ranges, branch comparisons, and locally available patches or PR refs. The skill does not analyze a purely hypothetical future change.

Example requests:

- "Analyze the blast radius of the staged changes."
- "What could commit `abc123` break outside the modified files?"
- "Check the blast radius of `main...feature/cache-cleanup` and prove the critical safety assumptions."
- "Analyze this local PR ref for serialized-contract and lifecycle effects."

## What to expect

The skill identifies what changed and who depends on the previous behavior. It checks the most consequential assumptions using focused tests or a temporary reproduction. It distinguishes a confirmed problem from a risk that still needs evidence.

For example, a producer might rename a field without updating a consumer. A passing producer test does not establish that the old consumer can read the new payload. The analysis should identify the affected reader, show what it checked, and say what remains unknown.

Name the target precisely. A staged change excludes unstaged corrections. If the requested version cannot be tested safely, the answer should explain the gap rather than substitute an unrelated test result.

The skill preserves existing work and removes only temporary resources it creates. Persistent tests and fixes require separate approval.

## Optional composition

When installed and loadable, `blast-radius` can use:

- `explain-code` for current mechanics;
- `clarify` for relevant rationale or expectation mismatches;
- project coding skills for language, framework, build, and test semantics;
- `unslop` for its final prose pass.

These integrations are optional. The core includes local fallbacks and does not fail or claim a companion ran when one is unavailable. Wide changes may use independent read-only reviewers when the host supports them, but one parent retains responsibility for synthesis.

## Access and privacy

Evidence stays local by default. Remote PRs, dependency sources, services, and running environments are accessed only when the user explicitly requests it and the boundary permits it. Secrets, sensitive personal data, and unrelated proprietary content are redacted from output.

## Boundaries

- `code-review` owns general defect and risk review.
- `blast-radius` owns explicitly invoked cross-boundary impact tracing and executable safety proof for a concrete change.
- `explain-code` owns ordinary current-code walkthroughs.
- [clarify](../clarify/SKILL.md) investigates a mismatch or a past decision.
- [debug-error](../debug-error/SKILL.md) diagnoses and fixes observed failures.
- [brainstorm](../brainstorm/SKILL.md) explores possible future changes.

The [analysis workflow](SKILL.md) does not authorize fixes, refactoring, documentation edits, or commits.

## Origin and license

This local, vendor-neutral adaptation is inspired by [Cursor pstack `blast-radius`](https://github.com/cursor/plugins/blob/fd6dd6f7276956a532bb78a748a8d2818b6eb5f4/pstack/skills/blast-radius/SKILL.md), written by Lauren Tan.

The upstream skill is distributed under the MIT License. See `LICENSE` for the retained notice.
