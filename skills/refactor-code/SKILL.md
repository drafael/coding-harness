---
name: refactor-code
description: Change existing code through narrow, behavior-preserving, test-backed simplification without speculative architecture or scope growth. Use for requests to refactor, clean up, restructure, or simplify code. Use explain-code instead when the user only wants an explanation of the current structure.
allowed-tools: Read, Grep, Glob, Bash, Write, Edit
---

# Focused Refactoring

Refactor for a specific, demonstrated benefit while preserving external behavior. Load applicable language/framework skills and repository instructions first.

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
   - Identify what callers can observe: results, errors, side effects, ordering, and any relevant compatibility or lifecycle guarantees.
   - Run the smallest relevant checks before editing. Record the inputs, results, and existing failures. If an important behavior lacks protection, add a focused characterization test when in scope and confirm it passes against the original code.
   - Use [Behavior preservation](references/behavior-preservation.md) for uncertain contracts, incomplete or flaky baselines, or changes that cross runtime boundaries. If a material risk cannot be checked, narrow the change or ask how to proceed.
   - For a performance claim, measure the relevant path. A more compact expression is not evidence of a speedup.
   - When a real trade-off could change the choice, use `arena` if available or compare locally. Include leaving the code alone. Apply the same behavior checks to each viable change.

3. **Refactor incrementally**
   - Make one coherent, reversible change at a time.
   - Prefer rename, inline, delete, simplify, or local extraction before new types or architecture.
   - Use existing project primitives and dependencies.
   - Repeat the baseline checks after each meaningful step under comparable conditions. Investigate differences before proceeding. State which behaviors the checks exercised and what remains unverified.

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
