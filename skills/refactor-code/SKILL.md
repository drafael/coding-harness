---
name: refactor-code
description: Refactor, clean up, simplify, or restructure existing code for a concrete benefit while preserving observable behavior. Use explain-code for a walkthrough and code-review to identify problems without editing. A refactoring does not authorize a behavior change.
allowed-tools: Read, Grep, Glob, Bash, Write, Edit
---

# Focused Refactoring

Refactor for a specific, demonstrated benefit while preserving external behavior. Load applicable language/framework skills and repository instructions first.

## Principles

- Prefer clear control flow and fewer concepts. Fewer lines or files alone do not establish an improvement. Leave the code unchanged if the proposed edit only moves complexity or adds risk without a concrete benefit.
- Respect the requested boundary. Ask before extending the work to another package, process, layer, or public contract.
- Share an abstraction only when multiple current consumers need it or an existing contract requires it. A private helper can name a meaningful operation or reduce nesting for one caller.
- Share a rule when its uses must change together. Keep similar code separate when it represents independent decisions.
- Keep bug fixes, dependency upgrades, performance rewrites, and unrelated cleanup separate. Do not add limits or reject valid inputs as part of a cleanup. Report a suspected defect without silently fixing it. If the user requests both a fix and a refactor, isolate their changes and checks.

## Workflow

1. **Establish the target**
   - Inspect the starting state, including staged, unstaged, and untracked work. Keep the user's edits intact. If your changes would overlap and you cannot separate them safely, ask before editing.
   - Read the implementation, callers, tests, and relevant conventions. Identify the specific maintenance cost, the smallest useful improvement, and what callers must still observe.
   - If the request is only for advice, describe the change without editing.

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

4. **Control scope and recover safely**
   - Ask before expanding the scope to multiple new production modules, a framework, a new ownership protocol, or a subsystem redesign. Explain the local alternative, its limits, and the regression risk.
   - After two unsuccessful or unverified attempts at the same problem, stop editing. Trace the complete path and identify the check that would distinguish the next approach. Remove only your own failed changes when safe. Never reset, clean, or restore unrelated work. Ask if you cannot separate the edits.

5. **Check the result**
   - Run the applicable broader checks. Compare the final diff with the starting state. Remove experiments, unused dependencies, and unnecessary abstractions introduced by your change.
   - If a contract changed unexpectedly, investigate it as a potential regression. Do not update documentation or snapshots to legitimize the change.
   - Report what became simpler, what you checked before and after, any pre-existing failures, and what remains unverified.

## Prohibited Defaults

Do not automatically:

- Apply design patterns, polymorphism, services, repositories, factories, or dependency injection merely to appear cleaner.
- Eliminate every instance of duplication.
- Add resilience, retries, caching, feature flags, monitoring, rollout machinery, or migration compatibility without a current requirement.
- Rewrite working library behavior with application-owned approximations.
- Add production hooks solely for tests.
- Commit, push, format the whole repository, update snapshots, or regenerate files without an explicit request or applicable repository requirement.

Success means the resulting code is easier to understand and has equal or lower conceptual complexity—not merely more modular files.
