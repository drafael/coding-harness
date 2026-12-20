---
name: refactor-code
description: Refactor, clean up, simplify, or restructure existing code for a concrete benefit while preserving observable behavior. Use explain-code for a walkthrough and code-review to identify problems without editing. A refactoring does not authorize a behavior change.
allowed-tools: Read, Grep, Glob, Bash, Write, Edit
---

# Focused Refactoring

Refactor for a specific, demonstrated benefit while preserving external behavior. Load applicable language/framework skills and repository instructions first.

## Work with other skills

Use available companions only for the part of the task that needs them:

- `explain-code` can trace callers and effects. Use `clarify` if behavior conflicts with the expected contract. A suspected bug is not permission to fix it.
- Use `test-coverage` to find material gaps and `write-tests` when adding or changing tests. Use `verify-and-show-evidence` for consequential runtime claims within the approved scope.
- Use `blast-radius` when the user asks for impact analysis of a concrete change. A refactoring request alone does not call for a separate investigation.
- If a local edit cannot solve the problem, explain why and ask before expanding scope. Use `brainstorm` for unresolved requirements or `architect` for a separately requested structural design. A design does not authorize a larger implementation.

Reuse earlier findings and the caller's acceptance checks. Do not invoke the caller again. If a companion is unavailable, inspect the relevant code and run the smallest suitable checks locally. No handoff grants additional authority to edit, delegate, or access other systems.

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
   - Identify what callers can observe: results, errors, side effects, ordering, and any relevant compatibility or lifecycle guarantees.
   - Run the smallest relevant checks before editing. Record the inputs, results, and existing failures. If an important behavior lacks protection, add a focused characterization test when in scope and confirm it passes against the original code.
   - Use [Behavior preservation](references/behavior-preservation.md) for uncertain contracts, incomplete or flaky baselines, or changes that cross runtime boundaries. If a material risk cannot be checked, narrow the change or ask how to proceed.
   - For a performance claim, measure the relevant path. A more compact expression is not evidence of a speedup.
   - When a real trade-off could change the choice, use `arena` if available or compare locally. Include leaving the code alone. Apply the same behavior checks to each viable change.

3. **Refactor incrementally**
   - Make one coherent, reversible change at a time.
   - Prefer a local rename, deletion, inline change, or extraction before introducing new types. Use [Refactoring techniques](references/refactoring-techniques.md) when choosing between transformations or checking how a rewrite might change behavior.
   - Do not switch styles just because one looks more modern. Compare what callers observe and what the next maintainer must understand.
   - Use existing project primitives and dependencies.
   - Repeat the baseline checks after each meaningful step under comparable conditions. Investigate differences before proceeding. State which behaviors the checks exercised and what remains unverified.

4. **Control scope and recover safely**
   - Ask before expanding the scope to multiple new production modules, a framework, a new ownership protocol, or a subsystem redesign. Explain the local alternative, its limits, and the regression risk.
   - After two unsuccessful or unverified attempts at the same problem, stop editing. Trace the complete path and identify the check that would distinguish the next approach. Remove only your own failed changes when safe. Never reset, clean, or restore unrelated work. Ask if you cannot separate the edits.

5. **Check the result**
   - Run the applicable broader checks. Compare the final diff with the starting state. Remove experiments, unused dependencies, and unnecessary abstractions introduced by your change.
   - If a contract changed unexpectedly, investigate it as a potential regression. Do not update documentation or snapshots to legitimize the change.
   - Report what became simpler, what you checked before and after, any pre-existing failures, and what remains unverified.

## When to suggest an architecture decision record

Skip routine cleanups. If a refactoring establishes a lasting rule that the diff alone cannot explain, such as which module owns transaction boundaries, offer an architecture decision record (ADR). Explain why the decision matters. If an existing ADR already covers it, link it instead.

Check project guidance and existing records before proposing a title and path for each independent decision. Follow local naming, numbering, template, and supersession rules. Use the project's ADR directory or suggest `docs/adr/` if none exists.

A refactoring request alone does not authorize writing an ADR. Wait for an explicit request or approval. Record the actual status, context, decision, alternatives considered, and consequences. Use `technical-writing` when available.

## Prohibited Defaults

Do not automatically:

- Apply design patterns, polymorphism, services, repositories, factories, or dependency injection merely to appear cleaner.
- Eliminate every instance of duplication.
- Add resilience, retries, caching, feature flags, monitoring, rollout machinery, or migration compatibility without a current requirement.
- Rewrite working library behavior with application-owned approximations.
- Add production hooks solely for tests.
- Commit, push, format the whole repository, update snapshots, or regenerate files without an explicit request or applicable repository requirement.

Success means the resulting code is easier to understand and has equal or lower conceptual complexity—not merely more modular files.

## Show what changed

When a visual helps, compare the old and new paths inline. Show which responsibility moved, which dependency disappeared, and what callers should still observe. If the reader remains unsure, follow the same input through both paths. A diagram does not prove equivalence.

When `diagram-design` is available and a complex change would be clearer in a self-contained HTML report, offer one. Wait for an explicit request or confirmation before generating HTML. Neither a refactoring request nor a request for more detail authorizes a report.

For an approved report, follow the skill's profile checks and `references/engineering-reports.md`. Distinguish expected behavior from executed checks, include remaining gaps, omit sensitive data, and check the report offline. If files are not permitted or the skill is unavailable, explain the comparison inline.
