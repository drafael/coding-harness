# Explain code skill

Use `explain-code` to follow a value, understand a component, or compare behavior before and after a change. Ask for the level of detail you need, from a direct answer to a line-by-line walkthrough.

## Example requests

- "Explain how this module works end to end."
- "Walk through this function line by line."
- "What happens after this event is published?"
- "Map the request flow and show where state changes."
- "Which component owns this data?"
- "What changed for a request that arrives exactly at the timeout?"

## Boundaries

- Use [clarify](../clarify/SKILL.md) for an unexpected result or the history of a design decision.
- Use [teach](../teach/SKILL.md) for a guided lesson rather than a one-off explanation.
- Use `code-review` to look for defects and `refactor-code` to change structure while preserving behavior.
- Use `brainstorm` to explore future options. Ask `architect` for a concrete structural design in plain language or by direct invocation.
- Use `technical-writing` for a standalone guide. Reuse the explanation of the existing code rather than tracing it twice.

## Structure

- [Explain code](SKILL.md) covers routine questions and how to choose the depth.
- [Exploration playbook](references/exploration-playbook.md) covers multi-file and subsystem tracing.
- The [explanation patterns](references/explanation-patterns.md) suggest ways to present common flows.
- The [language notes](references/language-notes.md) cover language semantics that affect behavior.

## Design principles

- Trace actual code instead of guessing from names.
- Scale depth to the question.
- Separate mechanics, documented contracts, and historical intent.
- State unresolved gaps.
- Do not turn explanation into unsolicited review or refactoring.
- Use diagrams only when they clarify a relationship.

## Origins and license

This vendor-neutral compilation adapts ideas from:

- [Quintin Henry’s Claude Command Suite `explain-code`](https://github.com/qdhenry/Claude-Command-Suite/blob/main/.claude/commands/dev/explain-code.md).
- [Cursor pstack `how`](https://github.com/cursor/plugins/tree/main/pstack/skills/how).

The first upstream repository identifies itself as MIT in its README badge but does not provide a separate license text or copyright notice. Cursor pstack `how` is MIT-licensed. See `LICENSE` for details and the retained pstack notice.
