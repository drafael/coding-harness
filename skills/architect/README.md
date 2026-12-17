# Architect skill

Use `architect` to decide how to implement an understood requirement. Start with the code a caller would write, then define the data, operations, and responsibilities that support it.

## Activation

Ask for a structural design in natural language on hosts that support automatic selection. You can also invoke the skill directly. In Pi:

```text
/skill:architect Architect the retry scheduler before implementation.
```

Other example requests:

- "Architect the types, signatures, and ownership for this approved caching design."
- "Define the caller API and module boundaries for the import pipeline."
- "Architect and implement this change, stopping if the agreed shape is disproven."

The first two requests authorize design only. The third explicitly includes implementation. Requesting a design file authorizes that artifact, not production changes.

“Explain the architecture,” “review this service,” and “refactor this class” do not request a new design. Nor does an implementation task qualify merely because it is complex.

## Behavior

A small design can be a call, a signature, and an explanation of the rule it enforces. For a larger change, follow one operation through the affected components. Identify who owns the data, errors, and cleanup, and how to check the guarantees callers rely on.

For example, when designing a retry scheduler, show how the caller schedules and cancels a retry. Explain who counts attempts and what happens if cancellation races with execution. Do not introduce a new scheduler if an existing component already meets the contract.

The skill compares alternatives when the difference could affect the decision. It returns the design in the conversation unless you request a file. If you also request implementation, it checks the result against the agreed design.

## Optional composition

The skill can reuse findings from `explain-code`, decisions made with `brainstorm`, and comparisons from `arena`. These integrations are optional. Project coding guidance governs implementation.

## Boundaries

- Use [brainstorm](../brainstorm/SKILL.md) to resolve what the system should do.
- Use [explain-code](../explain-code/SKILL.md) to understand the current architecture.
- Use [refactor-code](../refactor-code/SKILL.md) to simplify existing code without changing behavior.
- Use [code-review](../code-review/SKILL.md) to find defects and risks in existing code or a diff.

## Repository and privacy behavior

The skill keeps tracked files unchanged by default, preserves pre-existing work, and does not commit or push without a separate request. Evidence remains local unless remote access is requested and permitted. Secrets, sensitive personal data, and unrelated proprietary content are not reproduced.

## Structure

- [Architect](SKILL.md) describes the workflow, approval boundaries, and implementation checks.
- [Design review](references/design-review.md) helps evaluate an interface, data model, or responsibility.
- [Design package](references/design-package.md) shows how to present a substantial design.
- [License](LICENSE) retains the upstream MIT notice.

## Origin and license

This local, vendor-neutral adaptation is inspired by [Cursor pstack `architect`](https://github.com/cursor/plugins/blob/46125561306434d8a1d7745d540d8932ab0cd2a2/pstack/skills/architect/SKILL.md), written by Lauren Tan.

The upstream skill is distributed under the MIT License. See `LICENSE` for the retained notice.
