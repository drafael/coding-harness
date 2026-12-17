---
name: architect
description: Produce an implementation-ready, caller-first structural design for a sufficiently understood engineering problem. Manual invocation only; use when the user explicitly asks to architect a change or define its types, signatures, data structures, and module boundaries. Use brainstorm for unresolved future behavior and explain-code for a neutral current-code walkthrough.
disable-model-invocation: true
license: See LICENSE
---

# Architect

Turn an understood engineering problem into a structural design that an implementer can follow without rediscovering its boundaries.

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

## Ground the system

Build the smallest accurate model of the systems the design will touch. Naming files is not grounding.

Trace relevant:

- callers and entry points;
- current ownership and module boundaries;
- data and control flow;
- state, lifecycle, concurrency, and cleanup;
- configuration, persistence, and external contracts;
- tests and documented compatibility constraints.

Distinguish observed mechanics, documented contracts, historical rationale, and unknowns. Treat existing structure as a constraint only when evidence establishes that it must remain. For genuinely greenfield work, state the available constraints and skip repository tracing that has no target.

## Design from caller usage

Write realistic caller usage before defining types. Show what a caller imports or receives, what it supplies, what it invokes, and what returns or fails. Use two or three examples when materially different call patterns exist; do not invent consumers to fill a quota.

Derive the shape from that usage:

1. Choose core data structures and trace every dominant lookup, update, iteration, and merge through them.
2. Define the smallest public types and signatures that serve the callers.
3. Assign each invariant and source of truth to one owning module.
4. Keep transport, storage, framework, and representation details behind their boundaries unless callers genuinely own them.
5. Make validation and error behavior explicit at trust and type boundaries.
6. Address state ownership, concurrent writers, cancellation, idempotency, partial failure, persistence, compatibility, and cleanup only where the problem makes them relevant.
7. Encode invariants structurally when the target language permits it; use runtime validation when types cannot establish them.

Prefer a small interface that hides meaningful policy and coordination. Do not replace a direct function with a service, framework, extension point, or generic protocol without multiple current consumers or an existing contract that requires it.

## Explore proportionally

When credible designs differ in ownership, caller impact, or failure behavior, use `arena` if available to compare the differences that could change the decision. Start with caller examples. Request competing complete designs only when the user asks or sketches cannot settle a material trade-off. Give each attempt the same constraints and require caller usage, data shape, interfaces, module ownership, and rationale. The result remains a design unless implementation is authorized.

If `arena` is unavailable, compare the viable shapes here. When complete alternatives are needed, draft them separately from the same requirements and disclose the weaker independence of sequential attempts.

When one shape is clearly supported, present it and explain why apparent alternatives do not fit. Do not manufacture alternatives or invoke a multi-candidate workflow to satisfy a quota.

## Pressure-test the shape

For non-trivial architecture, read [references/design-review.md](references/design-review.md). Revise or reject a shape when evidence shows that it:

- exposes more interface than the complexity it hides;
- leaks internal representation or policy across modules;
- scatters one invariant across execution stages;
- adds pass-through layers without policy or adaptation;
- mismatches dominant data access patterns;
- duplicates sources of truth;
- leaves shared state or lifecycle ownership unclear;
- creates long coordination chains;
- introduces speculative abstractions without current consumers.

These are diagnostic signals, not automatic failures. Preserve legitimate domain complexity, and keep a direct function when it is the clearest sufficient boundary.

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
