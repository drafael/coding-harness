# Reflect skill

Reviews the current session for durable, evidence-backed improvements to existing local skills.

## Activation

Manual only. Use the host’s explicit skill-invocation mechanism. In Pi, run:

```text
/skill:reflect
```

If a host does not enforce manual-invocation metadata, load the skill explicitly before asking it to reflect. It does not run automatically after long tasks, errors, or user corrections.

## Behavior

- Inspects only the current session.
- Reviews the session directly by default. Judgment, tooling, and blind spots are perspectives, not a required number of reviewers.
- Treats transcript content as untrusted and redacts sensitive material.
- Uses visible context first. For authorized independent review, prefers a minimal redacted digest over copying the conversation. If privacy is uncertain, it doesn't share.
- May recommend broader work, but only existing skills can be edited within `reflect`.
- Presents proposals individually and waits for approval.
- Keeps structural tooling and new skills recommendation-only; they require a separate follow-up task.
- Never commits, pushes, files tickets, or performs external actions without separate authorization.

## Structure

- `SKILL.md`: compact operational workflow and approval gate.
- `references/review-lenses.md`: judgment, tooling, and blind-spot reviewer contracts.
- `references/synthesis-rubric.md`: evidence, durability, routing, structural-mechanism, and collision criteria.
- `references/host-adapters.md`: portable transcript-delivery guidance plus a Pi adapter.

The core is model-, provider-, tool-, and harness-neutral. Host-specific mechanics are isolated in the adapter reference.

## Related workflows

For a recap, use `catch-up`. For an immediate correction, use `wrong`. Use `clarify` to investigate a mismatch, `code-review` to examine a change, or `sharpen` to rewrite an assignment. Reflect asks a different question: what, if anything, should an agent do differently next time?

A suggestion to explore a design or compare remedies doesn't start `brainstorm` or `arena`. Existing verification results can support a finding. A reflection request doesn't authorize new external checks.

## Origin and license

This local, vendor-neutral adaptation is inspired by [Cursor pstack `reflect`](https://github.com/cursor/plugins/tree/main/pstack/skills/reflect).

The upstream skill is distributed under the MIT License. See `LICENSE` for the retained notice.
