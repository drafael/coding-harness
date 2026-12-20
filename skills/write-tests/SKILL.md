---
name: write-tests
description: Write or substantially modify unit, integration, component, and end-to-end tests. Use for requests to add tests or cover missing behavior. Use test-coverage for coverage reports, gap analysis, and tooling.
allowed-tools: Read, Grep, Glob, Bash, Write, Edit
---

# Write Tests

Write tests for the requested behavior: **$ARGUMENTS**

Follow repository instructions. Resolve **java-coder** or **typescript-coder** by name through the host, not by assuming a sibling directory. Reuse applicable guidance already in context. If the language skill isn't available, use the project's build configuration, CI commands, and existing tests. This skill covers test design and runner APIs.

For coverage analysis or tooling, use **test-coverage** when available. A request to identify gaps alone does not authorize writing tests.

## Process

Choose the test levels that exercise the requested behavior. Skip unrelated steps.

1. **Understand the project's test conventions**
   - Identify the language, runtime, package boundary, and every test runner relevant to the requested tests
   - Inspect dependencies, imports, runner configuration, package scripts, setup files, CI commands, and representative existing tests
   - For Java, apply **java-coder** when available. Use the [JUnit reference](references/junit.md) for JUnit suites.
   - For TypeScript or mixed TypeScript projects, apply **typescript-coder** when available and use the [TypeScript testing reference](references/typescript.md). Do not require TypeScript tooling for JavaScript-only projects.
   - Identify the runner for each affected suite. Load all matching references: [Vitest](references/vitest.md), [Jest](references/jest.md), [Node](references/node-test.md), [Bun](references/bun-test.md), or [Playwright](references/playwright.md). Apply each only to the tests it runs.
   - Follow repository conventions and the installed runner version over generic examples. If a reference is unavailable, use the existing suite as a guide.

2. **Analyse the code under test**
   - Identify the public interface and critical business logic
   - Map dependencies and external interactions
   - Note error conditions, edge cases, and validation rules
   - Follow repository coverage thresholds and use coverage to identify consequential gaps rather than gaming a universal percentage

3. **Plan the test strategy**
   - Choose the smallest test that can demonstrate the behavior. For example, a mock can verify a call but cannot prove a database query works.
   - If test strategies differ materially in confidence, reliability, or cost, use `arena` when available to compare them against the same regression. Reuse any strategy already selected during coverage analysis.
   - List what to mock or stub, and why
   - Prioritise business-critical paths first

4. **Write unit tests**
   - Test cohesive units through the smallest stable public or package boundary; tests do not need to map one-to-one to functions or methods
   - Cover relevant happy paths, edge cases, boundary conditions, and error/exception paths
   - Follow the AAA pattern (Arrange / Act / Assert) — use blank lines to separate phases, never write `// Arrange` comments
   - Use descriptive test names that explain the scenario being tested
   - Keep each test focused on one behaviour; avoid assertions on unrelated state

5. **Write integration tests**
   - Test real interactions among application-owned components and controlled dependencies such as in-process APIs, test databases, sandboxes, or contract servers
   - Do not contact production or uncontrolled live third-party services by default
   - Verify data flow across meaningful layer boundaries
   - Cover failure modes and partial failures, not just the happy path

6. **Write component or end-to-end tests when needed**
   - Exercise observable user behavior through framework-supported test APIs
   - Keep critical cross-boundary flows in E2E tests and lower-level edge cases in faster tests
   - Preserve accessibility, isolation, cleanup, and supported runtime/browser coverage

7. **Mocking and test data**
   - Use controlled dependencies or narrow fakes when isolation matters. Do not mock the behavior the test needs to prove.
   - Avoid over-mocking — if a mock replicates production logic, use a real object instead
   - Use factories or builders for complex test data; keep setup out of assertion code
   - Ensure tests are isolated — no shared mutable state between cases

8. **Apply applicable specialist concerns**
   - **Async code**: use the framework's async test utilities; test both resolution and rejection
   - **Security**: cover auth checks, input validation, and access control boundaries
   - **UI**: test rendered output, keyboard navigation, and ARIA semantics where relevant

9. **Validate and report**
   - Run the focused tests first, then the checks required by the project and language skill. Use the existing wrapper or package scripts.
   - Do not update snapshots, rewrite tracked artifacts, change dependencies, or contact unapproved services merely to validate.
   - Report which tests and checks ran, what they verified, and which integrations remain untested.
