---
name: explain-code
description: Explain how existing code works, where responsibilities live, or what changed in a diff. Use for direct answers, walkthroughs, algorithms, and control or data flow. Use clarify for unexpected results or historical intent and teach for progressive learning.
license: See LICENSE
---

# Explain code

Answer the question about the implementation first. Show which input, condition, or interaction produces the result. Base the explanation on the code, not on what a component's name suggests.

## Choose the depth

Infer the reader's goal and background from the request and conversation. A large subsystem can need a one-sentence answer. A single expression can need a detailed walkthrough.

- **Quick answer:** state the result and the condition that determines it.
- **Standard explanation:** describe the purpose, trace a representative input, and show the result.
- **Deep dive:** trace responsibilities, state, handoffs, and relevant failure paths across components.
- **Line by line:** account for every requested line. Group related lines only when doing so preserves the requested detail. Keep line numbers visible when they help the reader follow along.

If the target is unclear, ask one focused question only when choosing the wrong target would materially change the answer.

## Trace the implementation

Start with the smallest set of sources that can answer the question:

1. Find the relevant entry point, caller, or registration. For a supplied snippet, explain what the snippet establishes and flag any missing context.
2. Follow the input through decisions and transformations. Identify who owns the state, where it changes, and what leaves the component.
3. Check the types, configuration, dependencies, and error paths that affect this case. Stop at the requested boundary.
4. For a diff, compare the same scenario before and after the change. Identify what changed, the line or condition responsible, and what stayed the same. Distinguish the effect from the author's intent.

For a routine function, this file is enough. Read the following references only when they help:

- [Exploration playbook](references/exploration-playbook.md) for cross-component flows and uncertain entry points.
- [Explanation patterns](references/explanation-patterns.md) for presenting algorithms, requests, events, state changes, and diagrams.
- [Language notes](references/language-notes.md) for language or framework behavior that changes the result. Use applicable coding skills to check the project's version and execution model without turning style preferences into claims about existing code.

## State what the evidence establishes

- Source shows what a revision implements. A declared setting can be overridden. Check the effective configuration before claiming which branch ran.
- A test describes expected behavior. A passing run establishes only what its assertions checked under those conditions.
- Documentation describes a contract. When the implementation differs, say so. Do not infer a historical decision from its current effect.
- For a consequential runtime claim, use `verify-and-show-evidence` when available and authorized. Distinguish a trace reconstructed from code from a captured execution. State what remains unverified.

Cite important paths, symbols, and line ranges. Never assume a check, retry, transaction, or security guarantee merely because it is conventional. Redact sensitive values from excerpts and output.

## Keep the requested scope

Use available companion skills according to the request:

- `clarify` for an unexpected result or the reason behind a past decision.
- `teach` for a requested lesson and `technical-writing` for a standalone guide.
- `code-review` to find defects and `refactor-code` to change structure while preserving behavior.
- `brainstorm` to explore future designs and `architect` only when explicitly invoked for a concrete design.

When another skill asks for the current mechanics, supply only the missing facts and their evidence. Reuse prior findings and do not invoke the caller again. If a companion skill is unavailable, continue locally. Explanation alone does not authorize edits, delegation, or remote access.

## Explain

For a subsystem, start with its role and show the reader where to follow the main path. If a step is still unclear, try a concrete input or contrast two paths instead of repeating the overview.

Name the actor and action. For example, “`OrderService.submit()` writes the record and then publishes `OrderCreated`” tells the reader more than “the service delegates processing.” Include only the symbols or excerpts needed to follow the explanation.

For an algorithm, explain what stays true at each step. State complexity only when the implementation and data structures support it. Label illustrative inputs and distinguish them from observed output.

Use a diagram only when it makes a multi-stage or cross-component relationship easier to understand. Choose a portable text or Mermaid representation supported by the environment. Skip decorative diagrams and do not duplicate clear prose.

## Final check

Check that the answer follows the requested path and depth, cites the decisive evidence, and names unresolved gaps. Mention a possible defect only when it explains the behavior. Do not turn the answer into an unsolicited review.
