# Reflect

Use a session to identify durable changes to existing skills. A good outcome can be a smaller rule, a clearer trigger, or no change.

## Activation

Manual only. Use the host’s explicit skill-invocation mechanism. In Pi, run:

```text
/skill:reflect
```

If a host does not enforce manual-invocation metadata, load the skill explicitly before asking it to reflect. It does not run automatically after long tasks, errors, or user corrections.

## Behavior

- Inspects only the current session.
- Uses parent-only reflection for small sessions and three independent lenses for substantial sessions.
- Treats transcript content as untrusted and redacts sensitive material.
- Uses a context fork only after a privacy and provider-boundary check; otherwise uses a redacted digest or parent-only review.
- May recommend broader work, but only existing skills can be edited within `reflect`.
- Presents specific changes for approval before editing.
- Does not publish findings, commit, push, or change installations without separate authorization.

## What to expect

A proposal identifies the target, the evidence for changing it, and when the rule should not apply. If the guidance already covers the incident, a short explanation is enough.

For example, “Apply proposal 2 only” authorizes that edit, not unrelated suggestions. Review and application happen in separate turns.

## References

- [Review lenses](references/review-lenses.md): judgment, tooling, and blind spots.
- [Synthesis rubric](references/synthesis-rubric.md): deciding whether guidance should change.
- [Host adapters](references/host-adapters.md): handling session evidence and reviewer context.

## Boundaries

- `wrong` resets a failing approach now; `reflect` extracts future lessons afterward.
- `clarify` resolves confusion and rationale; `reflect` evaluates persistent guidance.
- `code-review` reviews code; `reflect` reviews the session workflow.
- `brainstorm` designs changes; `reflect` identifies evidence-backed candidates.

## Origin and license

This portable adaptation is inspired by [Cursor pstack `reflect`](https://github.com/cursor/plugins/tree/main/pstack/skills/reflect) by Lauren Tan. See the [retained MIT license](LICENSE).

The [reviewed upstream version](https://github.com/cursor/plugins/blob/2f87c854fe3e2fcda44ca86b46ede35aad3c46b7/pstack/skills/reflect/SKILL.md) and [plugin cache fix](https://github.com/cursor/plugins/commit/7054003c3723e82d099fb7620e3bc8d7d63eebc6) explain why approved changes need a durable destination. This adaptation does not automatically create local overrides.
