# Clarify skill

Use `clarify` when a result differs from expectations, when you suspect a defect, or when you want to know why someone made a decision. It separates the cause of the current behavior from the original reason for the design and any reason to keep it today.

For a neutral walkthrough, use [explain-code](../explain-code/SKILL.md). For a guided lesson, use [teach](../teach/SKILL.md). If you are rejecting the assistant's proposed solution, use `wrong`.

## Example requests

- "I don’t understand why this endpoint returns 404 only in production."
- "Shouldn’t this configuration flag enable retries?"
- "I expected X but got Y. What is happening?"
- "Why was this limit set to 100?"
- "Is this behavior intentional or a regression?"

## Structure

- [Clarify](SKILL.md) covers routine mismatches and explains when to investigate further.
- [Historical rationale](references/historical-rationale.md) shows how to trace a decision to its sources.
- [Evidence and confidence](references/evidence-and-confidence.md) explains how to describe conflicting records, inferences, and missing evidence.

## Design principles

- Check the expectation and the behavior independently.
- Distinguish what the source implements from what ran.
- Explain which facts support the conclusion and what remains uncertain.
- A request for an explanation does not authorize edits.

## Origins and license

This vendor-neutral compilation adapts ideas from:

- [Umputun’s `clarify`](https://github.com/umputun/cc-thingz/tree/master/plugins/workflow/skills/clarify).
- [Cursor pstack `why`](https://github.com/cursor/plugins/tree/main/pstack/skills/why).

Both upstream works are distributed under the MIT License. See `LICENSE` for the retained notices.
