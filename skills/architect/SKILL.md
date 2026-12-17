---
name: architect
description: Design the architecture, public API, types, or module boundaries of a proposed change when the user asks for a structural design. Use brainstorm for unresolved goals and explain-code for existing architecture. Ordinary implementation, review, debugging, or refactoring requests do not qualify. Design only unless implementation is also requested.
license: See LICENSE
---

# Architect

Design the smallest structure that meets the agreed requirements. Show how a caller uses it, who owns each decision, and how an implementer can check the result.

## Invocation and boundary

Use this skill when invoked directly or when the user asks for a structural design in natural language, such as “Propose the module boundaries for this importer.” A request to implement, explain, review, debug, or refactor code does not by itself request a design. Complexity alone is not a trigger.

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

Lead with the recommendation and the reason it fits. For a local decision, a call, a signature, and a test case may be enough. For a substantial design, use [Design package](references/design-package.md) to select the details an implementer needs.

- Show the caller, data, interface, owners, and relevant failure paths. Explain what changes and what stays compatible.
- Cite the decisive evidence. Distinguish the inspected implementation, documented requirements, executed checks, and proposed behavior. Label sketches and unimplemented bodies.
- Explain consequential trade-offs and what would change the recommendation. If an unresolved assumption could invalidate the design, check it within scope or make the recommendation conditional.
- Order the smallest implementation steps by dependency. State what would verify each important guarantee and which boundaries remain untested.

## After implementation is authorized

Follow repository and language guidance. Implement the smallest agreed step and compare the result with the proposed caller usage and acceptance checks. Do not widen the interface silently.

For an isolated mismatch, check whether the implementation missed a requirement or the design overlooked a case. Correct it locally when the agreed contract still holds.

Revisit the design when one finding disproves a fundamental assumption **or** repeated workarounds point to the same structural problem. An unsupported transaction boundary can rule out a design immediately. Several callers needing the same internal flag may reveal misplaced ownership.

Stop work that depends on the invalid assumption. Explain the evidence and the smallest revision. Ask before changing an agreed contract or expanding scope. Remove only your own failed experiments, preserve existing work, and repeat the affected checks.

Before finishing, check that the caller examples match the signatures, each important rule has an owner, and the checks cover the behavior you claim to have verified. Report deviations and remaining uncertainty.
