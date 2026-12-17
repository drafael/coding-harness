# Teach skill

Teaches repository-backed code and engineering work through a progressive, evidence-grounded conversation. It explains what something is and how it works. When rationale matters, it uses available evidence to explain why it was built that way. It does not change the repository.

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

- Infers the target, purpose, and useful starting depth from the conversation.
- Establishes mechanics from repository evidence and investigates rationale only when relevant.
- Separates observed behavior, documented rationale, inference, and unknowns.
- Starts with the smallest complete explanation and adds depth as the person responds.
- Uses code excerpts and diagrams only when they materially improve understanding.
- Remains read-only and routes requests for changes to another workflow.

When installed and loadable, `teach` can use `explain-code` for mechanics, `clarify` for rationale, and `unslop` for its final prose pass. These integrations are optional. The core includes local fallbacks and does not fail when companion skills are absent.

## Boundaries

- `explain-code` owns ordinary walkthroughs and current-code mental models.
- `clarify` owns standalone expectation mismatches and historical-rationale investigations.
- `code-review` owns defects, risks, and architectural criticism.
- `brainstorm` owns future designs and alternatives.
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
