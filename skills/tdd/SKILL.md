---
name: tdd
description: Fix a bug by proving a focused regression check fails before the fix and passes after it. Manual invocation only; use when the user explicitly invokes tdd or requests this test-first bug-fix workflow. Do not force broad test infrastructure or claim unobserved red/green evidence.
disable-model-invocation: true
license: See LICENSE
---

# TDD bug fix

Make the broken behavior executable before changing production code. The goal is a focused regression test that fails for the bug before the fix and passes afterward.

## Scope and companion skills

Run only after an explicit request for this workflow. This skill covers test-first bug fixes, not a general feature-development methodology or an automatic requirement for every coding task.

Follow repository instructions, language-specific conventions, and existing test conventions. Companion skills are optional: use an applicable language skill, `debug-error` for unresolved root-cause investigation, or `write-tests` for runner guidance only when installed and loadable. Otherwise inspect the relevant implementation, test setup, and representative tests directly. Use the project's available test runner and execution tools; do not require a particular runtime, shell, or tool API. Do not repeat investigation already established in the conversation.

## Red, green, then validate

1. **Understand the bug.** Establish intended behavior, observed behavior, the affected path, and the smallest observable reproduction. Resolve a material ambiguity before encoding it as an assertion.
2. **Choose the narrowest useful check.** Prefer an existing unit, component, integration, or regression-test boundary that exercises the failing behavior. Match the check to the actual boundary; a unit test alone does not prove a service integration or concurrency claim.
3. **Write the regression test first.** Add the smallest deterministic test that would have caught the bug. Assert intended behavior through a stable boundary, not implementation details or mocked copies of the production logic.
4. **Run it before fixing.** Confirm it fails for the intended reason. A compilation error, missing dependency, unavailable service, or unrelated failure is not red evidence for the bug. If it passes, reassess the reproduction or test before editing production code.
5. **Make the smallest fix.** Change the responsible production boundary while preserving nearby behavior, validation order, side effects, and error contracts. Do not redesign adjacent code or introduce production hooks solely for the test.
6. **Run it again.** Confirm the same regression test passes. Then run the smallest relevant nearby checks, expanding validation when the affected boundary warrants it.
7. **Refactor only if needed.** Keep cleanup local and behavior-preserving, with the regression test staying green. Do not turn the cycle into unrelated cleanup or coverage expansion.

## When a failing test is impractical

Do not build a broad harness just to satisfy the workflow. Brittle mocks, unrelated fixture churn, production-only state, uncontrolled services, and timing-dependent tests can cost more than they prove.

Use the closest safe, authorized executable check instead: a focused reproduction command, targeted script, browser check, snapshot comparison, or controlled integration check. Prefer demonstrating the same failure-before and success-after boundary. Do not update snapshots, weaken assertions, or alter expected behavior merely to make the implementation pass.

If you can't demonstrate the required failure, stop before implementing the change. Explain the blocker and the closest useful alternative. Ask before relaxing a test-first requirement, replacing a requested automated test, or expanding infrastructure or access. If the user asked only for a failing test, stop after demonstrating it.

Do not revert unrelated user changes to manufacture a before-state. If the fix already exists, report the missing baseline or use an isolated comparison only when safe and appropriate.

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
