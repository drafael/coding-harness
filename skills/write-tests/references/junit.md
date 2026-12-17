## JUnit

For Java tests, follow [java-coder's testing rules](../../java-coder/SKILL.md#testing) for naming, assertions, subject construction, fixtures, and test scope. This reference adds JUnit-specific guidance. If the language skill is unavailable, use the module's existing tests and build configuration.

### Test structure

- Keep each case focused on one observable outcome. Use parameterized tests when the action and assertions stay the same across inputs. Split cases when a parameter selects a different action or assertion path.
- Conditions in cleanup, polling, and synchronization helpers are fine. Do not turn a test into a second implementation of the behavior under test.
- Use static imports for established test APIs such as AssertJ's `assertThat` and Mockito's `verify`. Qualify ambiguous calls. Do not add AssertJ or Mockito to match an example.
- Use the module's configured JUnit generation, extensions, and lifecycle. Keep mutable fixtures isolated between tests and release resources the test owns.

### Validation

Use the repository's test command and its Maven or Gradle wrapper when present. Check that the intended tests actually ran, especially when filtering by class, method, or tag. A passing unit-test task does not verify a separate integration suite.
