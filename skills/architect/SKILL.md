---
name: architect
description: Produce an implementation-ready, caller-first structural design for a sufficiently understood engineering problem. Manual invocation only; use when the user explicitly asks to architect a change or define its types, signatures, data structures, and module boundaries. Use brainstorm for unresolved future behavior and explain-code for a neutral current-code walkthrough.
disable-model-invocation: true
license: See LICENSE
---

# Architect

Design the smallest structure that meets the agreed requirements. Show how a caller uses it, who owns each decision, and how an implementer can check the result.

## Invocation and boundary

Run only after explicit invocation. Do not activate merely because a task is non-trivial.

Accept a problem whose intended behavior and important constraints are sufficiently understood. When consequential requirements, product behavior, ownership, or alternatives are still unresolved, use `brainstorm` if it is installed and loadable. Otherwise ask one focused question at a time and establish those decisions locally before continuing.

The default deliverable is a design, not production code. Begin implementation only when the original request clearly includes it or the user approves it after reviewing the design. A request for a persistent design artifact authorizes only that artifact, not implementation.

## Preserve the repository and access boundary

Inspect local evidence before designing. When a repository is present, record its initial state before running commands that may generate files.

- Keep tracked files unchanged unless the user authorized a persistent artifact or implementation.
- Never reset, clean, overwrite, stage, or delete pre-existing work.
- Remove only temporary resources created by this workflow.
- Keep evidence local by default. Use remote sources or environments only when the user requested access and the privacy boundary permits it.
- Do not reproduce credentials, tokens, private keys, cookies, sensitive personal data, or unrelated proprietary content. Use a redacted placeholder and report the exposure.
- Do not commit or push unless separately requested.

Keep the design in the response unless the user requests a destination.

## Compose with optional skills

When installed and loadable:

- use `explain-code` to establish current mechanics and flow;
- use `clarify` for expectation mismatches or historical rationale;
- use `arena` for credible, consequential structural alternatives;
- use applicable project coding skills for language, framework, build, test, and implementation conventions;
- use `technical-writing` for a substantial persistent design artifact;
- use `unslop` for the final prose pass.

These skills are optional. When one is unavailable, perform the smallest equivalent local investigation, comparison, or prose check here. Do not claim that an unavailable skill ran, repeat evidence already established, or require a named model, provider, tool, command, or agent harness.

## Match the design to the question

Match the level of detail to the decision, not the size of the repository:

| Scope | What the implementer needs |
|---|---|
| Local | The call, signature, data shape, and rule the function enforces. |
| Component | Its public interface, responsibilities, dependencies, and failure behavior. |
| Subsystem | How modules interact, where state lives, and which contracts connect them. |
| Across systems | How independently deployed components remain compatible, including any migration constraints. |

For a cache key, a function and two examples of keys that must differ may be enough. Do not turn a local decision into a system design.

## Understand the existing implementation

Start with the caller affected by the change. Trace only what constrains the design:

- callers and entry points;
- current ownership and module boundaries;
- data and control flow;
- state, lifecycle, concurrency, and cleanup;
- configuration, persistence, and external contracts;
- tests and compatibility requirements.

For changes to existing interfaces or persisted data, use [Architecture evolution](references/architecture-evolution.md) to check what must keep working between steps.

Separate what the code does from what the contract requires. Check which callers depend on the current behavior. Do not preserve a structure solely because it exists. For a new system, start from requirements and state which constraints remain assumptions.

## Design from caller usage

Show a realistic call before defining types. Include the dependency the caller receives, its inputs, the result, and how the caller handles a relevant failure. Add another example only if it changes the design. For a new API, label proposed usage rather than inventing an existing consumer.

For examples of deriving a signature, representation, or boundary from a caller's needs, see [Design examples](references/design-examples.md). Use the project's own callers in the answer.

1. Trace the main operations, such as lookup, ordered iteration, update, or merge. Choose data structures that support those operations.
2. Define the smallest types and signatures that let callers complete their tasks. Keep transport, framework, and storage details private unless callers need to control them.
3. Name the owner of each rule, authoritative value, and resource. Show where the design prevents invalid states and where runtime checks are still necessary.
4. Trace the relevant error and cleanup paths. Address cancellation, concurrent writes, retries, partial failure, and persistence only where they affect the contract.

## Decide whether a new boundary helps

Start with the existing component or a direct function. Before adding a layer, explain which decision it hides, who benefits, and what becomes easier to change or verify. Weigh that benefit against the extra calls and coordination. A shared abstraction needs multiple current consumers or an established contract. A private helper can name a meaningful step for one caller.

When credible alternatives differ in ownership, caller impact, or failure behavior, use `arena` if available. Compare the same caller examples and constraints. If only one option fits, explain why without inventing alternatives.

If `arena` is unavailable, compare the options locally. Produce complete competing designs only on request or when sketches cannot resolve a material trade-off. Use the same requirements for each, show the interface, data, and ownership, and disclose when one author produced all candidates sequentially. Comparison does not authorize implementation.

## Check the proposed design

Trace a representative operation from the caller to the result. For a substantial design, use [Design review](references/design-review.md) to check the relevant boundaries.

Choose a realistic change or failure that could disprove the design. For example, if a write can fail, who decides whether a notification still goes out? Trace what the caller sees and which state remains. If a required guarantee depends on an unverified capability, flag it before recommending the design.

Revise the design when the example exposes a misplaced rule, unclear ownership, or unnecessary coordination. Do not build extension points for hypothetical cases.

## Return the design

For a substantial result, read [references/design-package.md](references/design-package.md). Adapt the package to the task and omit empty sections.

A useful design normally establishes:

- the problem and evidence-backed constraints;
- caller usage;
- data and interface shape;
- module ownership and end-to-end flow;
- relevant invariants, validation, errors, state, and lifecycle behavior;
- the synthesis decision when multiple candidates were compared;
- accepted trade-offs and real rejected alternatives;
- open questions and risks;
- the smallest dependency-ordered implementation sequence;
- the verification boundary for implementation.

Label pseudocode and unimplemented bodies clearly. Do not present a sketch as compiled or executed code. Keep genuine unknowns visible rather than filling them with a plausible design assumption.

## Follow through after implementation approval

After explicit implementation approval, follow repository instructions and load applicable project coding guidance when available. Implement the smallest agreed slice, then compare the result with the design.

Treat deviations as evidence. For an isolated mismatch, determine whether a requirement was missed, the design was wrong, or the implementation is overreaching, then make the narrowest correction. Do not silently widen interfaces.

Re-ground and redesign only when repeated deviations share the same cause, for example:

- recurring escape-hatch types, casts, or meaningless optional fields;
- unrelated edge cases requiring the same special branch;
- repeated ownership or synchronization workarounds;
- callers repeatedly learning internal rules;
- several implementation steps needing the same unplanned parameter or layer.

A hard case or one correction does not condemn the architecture. When the shape is disproven, remove the failed approach instead of preserving compatibility scaffolding for it, incorporate the implementation evidence, subtract unnecessary structure, and design again.

## Final check

Before returning a design or approved implementation, verify:

- real callers can use the proposed surface without learning hidden internals;
- data structures support the dominant access patterns;
- every important invariant and mutable state has an owner;
- complexity is hidden where justified rather than moved into extra layers;
- trade-offs, unknowns, and evidence limits are explicit;
- no speculative mechanism or unused extension point remains;
- persistence, repository, privacy, and implementation-approval boundaries were respected.
