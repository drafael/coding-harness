
## JUnit

Use the **java-coder** skill, but the instructions from this file take precedence over it for writing tests only

**Assertions**
- Always use AssertJ — never raw JUnit assertions

**Imports**
- Always use **static imports** for static methods, including but not limited to:
  - `org.assertj.core.api.Assertions.assertThat`, `org.assertj.core.api.Assertions.assertThatThrownBy`
  - `org.mockito.ArgumentMatchers.any`, `org.mockito.ArgumentMatchers.eq`
  - `org.mockito.Mockito.mock`, `org.mockito.Mockito.spy`, `org.mockito.Mockito.when`, `org.mockito.Mockito.verify`
  - `org.mockito.Mockito.doReturn`, `org.mockito.Mockito.doThrow`

**Naming**
- Test methods: `{methodName}_{precondition}_{expectedOutcome}`
- `@DisplayName`: human-readable sentence describing the scenario; never echo the method name
- The instance of the class under test: always `subject`

**Structure**
- Prefer straight-line test-case bodies: split scenarios when parameters select different actions or assertion paths. Retain parameterization when flow and assertions remain uniform.
- Conditions needed for cleanup, polling, or synchronization helpers are allowed; this is not a blanket ban on conditional syntax.
- Prefer `@InjectMocks` over constructing the tested class manually in `@BeforeEach`
- Prefer `var` for locals initialized by a constructor or builder call
- Extract expected values into named constants only when they appear in multiple test cases; inline single-use values

**Scope**
- Focus on business logic and application-owned contracts. Skip generated accessors and framework internals. Test entity invariants, DTO serialization, configuration binding, custom queries, and transaction behavior when they carry application-specific risk.
- Use a focused Spring test slice where it exercises the contract. For dialect-specific queries, constraints, or locking, use the relevant database engine. An H2 test alone cannot prove PostgreSQL behavior.
- For desktop applications, follow the [Java desktop testing guidance](../../java-coder/references/desktop-apps.md#testing-scope).

