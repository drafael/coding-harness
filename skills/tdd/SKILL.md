---
name: tdd
description: Fix a bug by proving a focused regression check fails before the fix and passes after it. Manual invocation only; use when the user explicitly invokes tdd or requests this test-first bug-fix workflow. Do not force broad test infrastructure or claim unobserved red/green evidence.
disable-model-invocation: true
license: See LICENSE
---

# Test-driven development

Write or select a check for one missing or broken behavior. Demonstrate the failure, implement the behavior, and show that the same check passes.

## Before editing

Identify the affected version, inputs, and starting state. In Git, account for staged, unstaged, and relevant untracked work. A clean checkout of `HEAD` may not reproduce the user's failure. Preserve existing changes and ask if you can't separate overlapping edits safely.

## Scope and companion skills

Use this workflow only for explicitly requested test-first bug fixes or features. A request to explain TDD, plan tests, or write tests alone doesn't authorize production edits.

For a feature, start with the smallest useful outcome and a concrete acceptance example. Apply the cycle below to missing behavior instead of a defect. For a warning required below 48 hours, first demonstrate the missing warning at 24 hours. Implement it, then check the exact cutoff. If that check already passes, don't manufacture a failure. Don't invent policy or design the entire feature up front.

Write and run the test first, even if the interface is new. A missing symbol can show an API is absent, but it doesn't demonstrate a runtime failure. If needed and in scope, add only enough of the interface to run the test. Report that setup and demonstrate the behavioral failure before implementing the feature.

Follow repository instructions, the applicable language rules, and the project's test conventions. Reuse established findings. When available and relevant:

- Apply `java-coder` or `typescript-coder` for project rules and `write-tests` for test design and runner guidance.
- Use `clarify` for disputed expectations or `debug-error` to isolate the cause. Reproduce the failure before implementing a fix.
- Use `verify-and-show-evidence` for consequential runtime claims. Use `arena` only when competing approaches materially change confidence, cost, or risk.
- Apply `refactor-code` for behavior-preserving cleanup after green. Reserve `test-coverage` and `blast-radius` for separately requested coverage or impact analysis.

Without a companion, follow existing code, tests, and project commands. Don't restart this workflow through another skill. No handoff grants permission to edit, install tools, access services, or delegate work.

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

If you can't demonstrate the required failure, stop before implementing the change. Explain the blocker and the closest useful alternative. Ask before relaxing a test-first requirement, replacing a requested automated test, or expanding infrastructure or access. If the user asked only for a failing test, stop after demonstrating it.

If a fix already exists, don't undo it to manufacture red. When safe, compare the same check against isolated copies of the affected and corrected versions. Keep inputs, configuration, dependencies, and build steps equivalent. Note differences that could explain the result. Remove only temporary resources you created.

Label this a retrospective comparison, not test-first development. If the affected version can't be reconstructed, report only the evidence you have.

## Finish with evidence

Compare the expected result with what you actually observed before and after. Mention nearby checks, existing failures, and material gaps separately. Don't infer a pass from missing evidence.

Use a short description or one of these labels when it clarifies the result:

- **Red → Green:** the check failed for the intended reason before implementation and passed afterward.
- **Red only:** you demonstrated the failure but haven't verified a fix.
- **Green only:** the check passed on the current version without an observed failure on the earlier version.
- **Retrospective:** you compared versions after the change existed. Report both results without claiming test-first development.
- **Inconclusive:** the check ran, but the results don't distinguish the defect from another cause.
- **Blocked:** a required check couldn't run. Name what's missing.

Name the command or test when it helps reproduce the result. Tests prove only the boundary they exercise.

For examples of a misleading pass, a source compatibility failure, and out-of-order responses, see [Worked examples](references/worked-examples.md).
