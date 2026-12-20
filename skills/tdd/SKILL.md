---
name: tdd
description: Fix a bug by proving a focused regression check fails before the fix and passes after it. Manual invocation only; use when the user explicitly invokes tdd or requests this test-first bug-fix workflow. Do not force broad test infrastructure or claim unobserved red/green evidence.
disable-model-invocation: true
license: See LICENSE
---

# TDD bug fix

Make the broken behavior executable before changing production code. The goal is a focused regression test that fails for the bug before the fix and passes afterward.

## Before editing

Identify the affected version, inputs, and starting state. In Git, account for staged, unstaged, and relevant untracked work. A clean checkout of `HEAD` may not reproduce the user's failure. Preserve existing changes and ask if you can't separate overlapping edits safely.

## Scope and companion skills

Run only after an explicit request for this workflow. This skill covers test-first bug fixes, not a general feature-development methodology or an automatic requirement for every coding task.

Follow repository instructions, language-specific conventions, and existing test conventions. Companion skills are optional: use an applicable language skill, `debug-error` for unresolved root-cause investigation, or `write-tests` for runner guidance only when installed and loadable. Otherwise inspect the relevant implementation, test setup, and representative tests directly. Use the project's available test runner and execution tools; do not require a particular runtime, shell, or tool API. Do not repeat investigation already established in the conversation.

## Red, green, refactor: one behavior at a time

1. **Establish the contract.** Identify the affected path and smallest reproduction. Resolve material ambiguity first. Derive expected results from the request, a specification, or a known-good example, not from the implementation. Check test doubles against the dependency's documented behavior, a representative response, or a contract test. A mock can show what the caller sent, not whether a database accepted it.
2. **Choose the narrowest useful check.** Prefer an existing unit, component, integration, or regression-test boundary that exercises the failing behavior. Match the check to the actual boundary; a unit test alone does not prove a service integration or concurrency claim.
3. **Choose or write the test first.** Reuse a test that already captures the behavior. Otherwise add the smallest deterministic check through a stable interface. Assert the outcome, not implementation details or mocked copies of the logic.
4. **Verify red.** Run the check before implementing the change. Confirm the intended case ran and failed for the expected reason. A compiler, configuration, or startup error counts only when it demonstrates the specific contract violation. If the check passes or fails for another reason, reassess before proceeding. Neither suite totals nor an exit code prove the case ran. See [Regression evidence](references/regression-evidence.md) for filters, stale builds, and ambiguous results.
5. **Make the smallest fix.** Change the responsible production boundary while preserving nearby behavior, validation order, side effects, and error contracts. Do not redesign adjacent code or introduce production hooks solely for the test.
6. **Verify green.** Rerun the same check under equivalent conditions. Confirm the intended case ran and passed. If it still fails, use the failure to reassess the cause. Don't adjust the expectation to fit the result.
7. **Refactor only if needed.** Once green, simplify locally without changing behavior. Rerun the focused check after cleanup. Check nearby behavior, including earlier cases, and run the validation required by the project.

Let each result guide the next case. Repeat only for remaining requested behavior. If two attempts to fix the same issue fail or remain unverified, stop editing, trace the full path, and identify what would verify the next change.

## When a failing test is impractical

Avoid broad harness changes, brittle mocks, and tests that depend on timing or uncontrolled state. For intermittent failures, isolate the trigger and control the relevant event order rather than sleeping or retrying until green. A passing run alone doesn't establish that a race is fixed.

Use the closest safe, authorized executable check if the request allows it. Compare the same operation before and after. A script, browser check, or controlled integration test may be more informative than a unit test. Never weaken assertions or update snapshots just to pass.

See [Difficult reproductions](references/difficult-reproductions.md) for asynchronous work, concurrency, and integration boundaries.

If the user explicitly requires an automated regression test and satisfying it needs substantial new infrastructure or scope, explain the blocker and ask before substituting a different deliverable. Otherwise report the practical alternative and its limits. If execution is unavailable, say what remains unverified; do not invent failing-before or passing-after results.

If a fix already exists, don't undo it to manufacture red. When safe, compare the same check against isolated copies of the affected and corrected versions. Keep inputs, configuration, dependencies, and build steps equivalent. Note differences that could explain the result. Remove only temporary resources you created.

Label this a retrospective comparison, not test-first development. If the affected version can't be reconstructed, report only the evidence you have.

## Finish with evidence

Report concisely:

- the test or check and the bug-specific failure observed before the fix;
- the passing-after result and nearby validation actually run;
- any skipped check, blocker, or integration behavior still unverified.

Name the command or test when it helps reproduce the result. Tests prove only the boundary they exercise.
