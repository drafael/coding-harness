---
name: refactor-code
description: Change existing code through narrow, behavior-preserving, test-backed simplification without speculative architecture or scope growth. Use for requests to refactor, clean up, restructure, or simplify code. Use explain-code instead when the user only wants an explanation of the current structure.
allowed-tools: Read, Grep, Glob, Bash, Write, Edit
---

# Focused Refactoring

Refactor for a specific, demonstrated benefit while preserving external behavior. Load applicable language/framework skills and repository instructions first.

## Work with other skills

Use available companions only for the part of the task that needs them:

- `explain-code` can trace callers and effects. Use `clarify` if behavior conflicts with the expected contract. A suspected bug is not permission to fix it.
- Use `test-coverage` to find material gaps and `write-tests` when adding or changing tests. Use `verify-and-show-evidence` for consequential runtime claims within the approved scope.
- Use `blast-radius` only when explicitly invoked for a concrete change. It analyzes the effects of a diff rather than implementing it.
- If a local edit cannot solve the problem, explain why and ask before expanding scope. Use `brainstorm` for unresolved requirements or `architect` for a separately requested structural design. A design does not authorize a larger implementation.

Reuse earlier findings and the caller's acceptance checks. Do not invoke the caller again. If a companion is unavailable, inspect the relevant code and run the smallest suitable checks locally. No handoff grants additional authority to edit, delegate, or access other systems.

## Principles

- Prefer less code, fewer concepts, and clearer control flow over abstraction, extensibility, or pattern use.
- Keep the change within the requested boundary. Ask before crossing packages, processes, layers, or public APIs.
- A new abstraction needs multiple current consumers or a clear existing contract. Hypothetical reuse does not count.
- Small duplication is preferable when sharing would create coupling or obscure behavior.
- Do not combine refactoring with dependency upgrades, formatting sweeps, security programs, performance rewrites, or unrelated cleanup.
- Do not change valid behavior, add arbitrary limits, or harden against theoretical threats under the label of refactoring.

## Workflow

1. **Establish the target**
   - Identify the concrete readability, duplication, complexity, or maintenance problem.
   - Read the implementation, callers, tests, and repository conventions.
   - State the smallest viable change and what behavior must remain unchanged.

2. **Establish evidence**
   - Run the smallest relevant existing tests before editing.
   - Add characterization tests only when changed behavior is otherwise unprotected or ambiguous; do not build an exhaustive test framework first.
   - For performance work, require a measurement or an obviously material hot-path problem.
   - If several simplifications preserve the contract, use `arena` when available to compare their maintenance cost against leaving the code alone. Challenge any extra abstraction against the smallest local change. Keep the same behavior checks for each option.

3. **Refactor incrementally**
   - Make one coherent, reversible change at a time.
   - Prefer rename, inline, delete, simplify, or local extraction before new types or architecture.
   - Use existing project primitives and dependencies.
   - Run focused validation after each meaningful step.

4. **Control scope**
   - If the work requires several new production modules, a generalized framework, a lifecycle/ownership protocol, or subsystem redesign, stop and ask for approval with a simpler alternative and regression risk.
   - If two attempts fail or remain unverified, revert to the last known-good state and reassess the actual boundary instead of layering more machinery.

5. **Finish cleanly**
   - Run the appropriate broader validation.
   - Review the complete diff for behavior changes and remove dead experiments, unnecessary APIs, speculative limits, unused dependencies, duplicate paths, and one-consumer abstractions.
   - Update documentation only where the refactor changed an actual contract or operating procedure.

## Prohibited Defaults

Do not automatically:

- Apply design patterns, polymorphism, services, repositories, factories, or dependency injection merely to appear cleaner.
- Eliminate every instance of duplication.
- Add resilience, retries, caching, feature flags, monitoring, rollout machinery, or migration compatibility without a current requirement.
- Rewrite working library behavior with application-owned approximations.
- Add production hooks solely for tests.
- Commit, format the whole repository, update snapshots, or change generated files unless requested or required by repository policy.

Success means the resulting code is easier to understand and has equal or lower conceptual complexity—not merely more modular files.
