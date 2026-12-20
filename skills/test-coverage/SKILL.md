---
name: test-coverage
description: Analyze coverage reports, identify meaningful test gaps, measure improvements, or configure coverage tooling when requested. Use write-tests for test authoring. Applies across languages and frameworks. A coverage review alone does not authorize changes.
allowed-tools: Read, Grep, Glob, Bash, Write, Edit
---

# Test Coverage

Identify which important behaviors lack test coverage within the scope of the user's request.

## Match the request

- **Analyze or recommend:** inspect existing reports, tests, and source. Run the project's coverage command when appropriate. Report gaps and proposed tests without editing tests, production code, dependencies, CI, thresholds, or exclusions.
- **Improve coverage:** identify consequential gaps, then use **write-tests** when available to implement the requested tests. Recheck the affected behavior and compare equivalent measurements. Do not refactor production code just to expose a branch.
- **Configure coverage:** change tooling, reports, or gates only as requested. Preserve existing runners and build conventions. If measurement requires installing a provider or changing configuration outside the request, explain what is missing and ask first.

Follow repository instructions and the applicable language skill. **java-coder** and **typescript-coder** govern their respective project and validation rules. This skill guides measurement and prioritization, not assertion libraries, mocking, or test structure. If a companion skill is unavailable, follow the project's existing conventions.

## Establish the baseline

1. Identify the package or module, relevant suites, configured coverage provider, reporting task, and CI gates. Use the project's wrapper or scripts. Check whether a focused run collects the same sources and suites as CI.
2. Inspect the command before running it. Use ignored or isolated report output. Do not overwrite tracked files, update snapshots, or access unapproved services to collect coverage.
3. Trace execution data from collection through reporting to each gate. After an output path change, check inherited configuration and downstream consumers. Verify that reports use matching source and build artifacts. Combining compatible runs is valid; stale or mismatched data is not.
4. Distinguish failing tests from collection, mapping, report, and threshold failures. A missing report is not 0% coverage. If measurement is unavailable, label findings from source inspection as unmeasured.

For example:

- **Java:** if the build uses JaCoCo, check which unit and integration tasks collect execution data and which class files the report and verification tasks analyze. Running a report goal alone does not show that the intended tests ran.
- **TypeScript:** check the configured provider, source maps, project filters, and whether unexecuted files are included. A passing coverage run does not replace the project's compiler-backed type check for changed tests.

## Prioritize gaps

Read the assertions alongside the report. A covered line can still lack a meaningful assertion. An uncovered branch may be unreachable under the supported contract.

- Prioritize data integrity, authorization, business rules, lifecycle cleanup, and likely failure paths. Include boundary values, cancellation, or concurrency when the application depends on them.
- For each significant gap, name the scenario, the expected observable outcome, and the smallest test that could detect a regression. For example, a mocked repository cannot establish that a custom query returns the right rows.
- When several ways to close a gap differ materially in cost or confidence, use `arena` if available to compare which regression each would catch. Pass the recommendation to `write-tests` only when test changes are requested. A review remains read-only.
- For legacy code with unclear behavior, consider a characterization test before a requested change. Distinguish what the code does today from what the contract requires.
- Skip generated boilerplate and framework internals when choosing tests. Do not silently exclude them from measurement. Flag suspected dead code separately rather than deleting it.
- Respect existing thresholds. Do not add low-value tests, weaken a gate, or change the denominator to improve a percentage.

## Verify and report

For test changes, run the focused tests and applicable project checks. Repeat coverage with the same scope and settings when comparing results. If the provider, included sources, or suites changed, explain the difference instead of claiming a direct gain.

For requested tooling changes, verify collection, report generation, and the configured gate separately. Document any intentional exclusion or threshold change. Add mutation testing or CI automation only when in scope.

Report:

- Commands or existing reports used, their scope, and any failures or skipped checks.
- Available metrics by name, such as lines, branches, statements, functions, or methods. Distinguish measured values from estimates and focused runs from repository totals.
- The highest-risk remaining gaps, tests added or recommended, and what the evidence does not prove.
