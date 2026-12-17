# Teach skill

Use `teach` to learn how a project works through examples and follow-up questions. It adapts to what you already understand and leaves the repository unchanged.

## Activation

To start a lesson directly, use your host's skill command. In Pi:

```text
/skill:teach Show me how a request moves through this service, one step at a time.
```

On hosts that support automatic selection, ask for a lesson in plain language:

- “Teach me how request retries work in this service.”
- “Help me learn this subsystem one concept at a time.”
- “Give me practice predicting how this state machine responds to events.”

An ordinary walkthrough belongs to `explain-code`. A request for more detail alone does not start a lesson. Follow-up questions during a lesson stay in that conversation.

## Behavior

- Start with the smallest complete answer and build on it across turns.
- Use examples from the project. Distinguish a trace through the source from an observed execution.
- If a step is unclear, try another explanation or contrast two inputs rather than repeating the same description.
- Keep teaching read-only. A request to understand a change does not authorize another change.

The lesson can use [explain-code](../explain-code/SKILL.md) to trace the implementation and [clarify](../clarify/SKILL.md) to investigate an unexpected result or past decision. If either skill is unavailable, use the relevant project evidence directly.

## Boundaries

- `explain-code` answers ordinary questions about current behavior.
- `clarify` investigates discrepancies and the reasons for past decisions.
- `code-review` identifies defects and risks.
- `brainstorm` explores future alternatives.
- `technical-writing` owns substantial standalone documents.
- `teach` guides progressive learning when requested directly or in natural language.

## Structure

- `SKILL.md`: self-contained teaching, evidence, pacing, and visual workflow.
- `README.md`: activation, examples, boundaries, structure, and provenance.
- `LICENSE`: retained upstream MIT notice.

The skill does not require a named model, provider, tool, command syntax, subagent type, runtime, or agent harness. Host-specific invocation is documented only as an example.

## Origin and license

This local, vendor-neutral adaptation is inspired by [Cursor pstack `teach`](https://github.com/cursor/plugins/blob/fd6dd6f7276956a532bb78a748a8d2818b6eb5f4/pstack/skills/teach/SKILL.md), written by Lauren Tan.

The upstream skill is distributed under the MIT License. See `LICENSE` for the retained notice.
