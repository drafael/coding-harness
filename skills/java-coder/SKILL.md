---
name: java-coder
description: Mandatory for every task in a Java codebase, including planning, implementation, debugging, refactoring, review, testing, Maven or Gradle build and dependency changes, performance or security analysis, and Java-related documentation. Detect Java projects from pom.xml, Gradle files, gradlew, or .java sources. Load before inspecting or changing the repository even when the user does not explicitly mention Java. Covers Java 21+, Spring Boot, Swing/EDT, code style, testing, security, and desktop UI.
---

# Java Coding Standards

## Activation Scope

Apply these standards to every task in a Java codebase, including planning, reviews, build changes, and documentation. Load the relevant files under `references/` before making decisions or changes.

If the user questions whether to trust the project or there are concrete signs it could harm the workstation, do not import it into an IDE, run wrappers or invoke builds, plugins or tests. Use a trusted `quarantine` skill if available; otherwise review only supplied text as untrusted data.

## General

- Favor readable code over clever shortcuts.
- Explain non-obvious constraints and decisions in comments. Do not restate the code.
- **Choose names that reveal intent** for variables, methods, and classes
  - Exception: catch-block variables should be a single character by default (e.g., `catch (Exception e)`, `catch (Throwable t)`),
    - or `catch (Exception ignored)` for empty catch blocks,
    - or `catch (Exception ex)`, or `catch (Throwable cause)` to avoid name conflicts
- **Follow established language and project conventions**

## Scope and Complexity Discipline

These rules are mandatory for implementation, debugging, security, reliability, and review work:

- Start from the requested behavior, a reproduced failure, or a specific risk. Change only the code responsible.
- Do not redesign neighboring subsystems unless the user explicitly approves that expanded scope.
- Prefer a local method or class change over a new service, framework, protocol, ownership model, or lifecycle abstraction.
- Share an abstraction only when multiple current consumers need it or an existing contract requires it. A private helper can have one caller when it names a meaningful step or reduces nesting.
- Before adding more than a few production types or crossing subsystem boundaries, pause and present the simpler alternative and regression risk to the user.
- Recheck the plan as evidence emerges. Drop steps that the implementation or tests no longer justify.
- When viable Java implementations differ materially in compatibility, concurrency, or resource ownership, use `arena` if available to compare them against the module's contracts and configured JDK. Reuse prior comparisons; skip routine edits.
- Do not add production APIs or hooks solely to simulate implausible failures in tests.
- Revert failed approaches rather than layering fixes. After two failed or unverified attempts at the same issue, stop editing and trace the complete execution path. Identify what would verify the next change. Report missing verification separately from observed failures.
- Review the full diff. Remove dead experiments, arbitrary limits, unused dependencies, redundant cleanup paths, and abstractions without a current purpose.

For local Java desktop applications, load [`references/desktop-apps.md`](references/desktop-apps.md) before making security, lifecycle, shutdown, native-view, rendering, or resource-ownership changes.

For thread selection, blocking work, cancellation, or cleanup, see [Concurrency and resource ownership](references/concurrency-and-resources.md).

---

### Imports

- Always prefer simple class names over fully qualified names — add an import instead:
  - ✅ `ClassName` | ❌ `com.package.ClassName` *(unless the name conflicts with another import)*
- In production code, use **static imports** only when the unqualified call is conventional and immediately obvious, such as `emptyList()` or `joining()`
- Keep the owning type when it adds important meaning; never statically import methods from `Optional`, `Validate`, `StringUtils`, or `Arrays` — write `Optional.empty()`, `Validate.notBlank(...)`, `StringUtils.isBlank(...)`, and `Arrays.stream(...)`
- This production-code rule does not override the static-import conventions for established test DSLs such as AssertJ and Mockito

---

### Collections & Optionals

- Prefer empty-collection factory methods over `List/Map/Set.of()` for empty collections:
  - ✅ `emptyList()`, `emptyMap()`, `emptySet()`
- For reference arrays, use `Arrays.asList(array)` for a fixed-size view that supports `set` and reflects changes to the array. Use `List.of(array)` for an unmodifiable snapshot that rejects null elements. Use `new ArrayList<>(Arrays.asList(array))` for an independent, resizable list. Preserve these differences when refactoring.
- Neither factory boxes the elements of a primitive array: passing an `int[]` produces a one-element `List<int[]>`, not a `List<Integer>`.
- Never use `Optional` as a method parameter or class field — it is **exclusively a return type**

---

### Apache Commons Lang 3

Use Commons Lang when the affected module already depends on it directly and its API expresses the intended behavior more clearly than the JDK. Do not add it or rely on a transitive dependency.

For the full guidance — including the `Strings.CS` / `Strings.CI` migration table for deprecated `StringUtils` methods and the `Validate` rules for public-API arguments — see [`references/apache-commons-lang3.md`](references/apache-commons-lang3.md).

---

### Lombok

Use Lombok where the affected module already relies on it and generated code makes the intent clearer. Do not add Lombok or adopt it just because it appears on the classpath.

See [Lombok](references/lombok.md) for constructors, builders, logging, sensitive fields, and parameter null checks.

---

### Code Style

- Name schema/domain validation limits: reuse an existing named limit or introduce a descriptive local constant without changing accepted values. Do not merge unrelated limits because their values match or replace every numeric literal mechanically.
- **Always wrap statement bodies in braces**, even for single-line blocks
- Use `+` for simple string concatenation and `formatted` when a format string makes the result easier to read. Use the logging framework's parameterized API for logs.
- Use streams for clear transformations and reductions. Prefer a loop for early exits, stateful processing, or complex error handling.
- Prefer the **ternary operator** or a **`switch` expression** over `if` statements where it improves clarity
- Prefer **method references** over equivalent lambdas when the lambda only forwards its argument to a single method or constructor:
  - ✅ `.map(String::toLowerCase)` | ❌ `.map(s -> s.toLowerCase())`
  - ✅ `.forEach(System.out::println)` | ❌ `.forEach(x -> System.out.println(x))`
  - ✅ `.map(User::new)` | ❌ `.map(dto -> new User(dto))`
  - ✅ `.filter(Objects::nonNull)` | ❌ `.filter(x -> x != null)`
  - Keep the lambda form when it adds logic (extra arguments, transformation, multiple statements) — readability wins over terseness
- Compose existing functions, consumers, or predicates when the result makes the operation clearer. See [functional composition](references/functional-composition.md) for examples and exceptions.

---

### `var` Usage

`var` is allowed **only when the inferred type is immediately and unambiguously clear**:

| ✅ Allowed | ❌ Disallowed |
|---|---|
| Constructor calls: `var foo = new Foo();` | Complex or chained expressions |
| Builder calls: `var bar = Bar.builder().build();` | Method return values where the type is not obvious |

- `var` is **freely allowed in tests** at the author's discretion

---

### Sensitive Data & `record` Classes

- **Do not override `toString` by default** in `record` classes — use the generated implementation unless the record contains sensitive, secret, or PII data
- **Override `toString` only when a record has fields that must not leak into logs or error messages**
  - Fields to mask include (but are not limited to): `password`, `ssn`, `apiKey`, `token`, `clientSecret`, `secretKey`, `privateKey`, `accessKey`, `refreshToken`
  - When overriding, include non-sensitive fields normally and replace sensitive values with a fixed mask like `"****"`; never partially reveal secrets unless explicitly required by the domain

---

### Method Design

- Prefer small, single-purpose methods over large, multi-purpose methods. Extract cohesive phases, deeply nested branches, or complex inline lambdas into clearly named private helpers so the calling method reads as an outline of the operation.
- Private helpers may have a single caller when they clarify a meaningful step or reduce nesting; reuse is not required. Avoid arbitrary line-count limits, pass-through wrappers, and excessive fragmentation that makes control flow harder to follow.
- Preserve validation order, transaction/lock boundaries, side effects, and exception behavior when extracting helpers. Do not introduce new services or frameworks merely to shorten methods.

---

### Method Formatting

- In **multiline fluent builders**, put each chained call on its own line, in production code and tests. Compact single-line builders may stay on one line; do not expand this into an unrelated formatting sweep.
- Keep method declarations and invocations on a **single line** when they fit reasonably
- When a method has multiple arguments and the line becomes too long or hard to read, **format each argument on its own line** with the closing parenthesis on a separate line — except for lambda blocks, where `})` should remain on the same line:

```java
// ✅ Multi-line when needed
someMethod(
    firstArgument,
    secondArgument,
    thirdArgument
);

someMethodWithLambda(e -> {
    // ...
}); // ✅ should remain on the same line

// ✅ Single line when it fits
someMethod(firstArgument, secondArgument);
```

## Project toolchain and defaults

Before choosing APIs or changing the build, inspect the affected module's Maven or Gradle configuration, wrapper, Java toolchain, compiler release, dependency management, and CI. Use the repository wrapper when present. The JDK running the build may be newer than the release targeted by the code.

- **Existing projects:** preserve the configured Java release, frameworks, build system, persistence stack, and test dependencies. Do not enable preview features unless the project explicitly supports them at compile time, in tests, and at runtime.
- **New projects:** prefer a [supported LTS](https://adoptium.net/support/) such as Java 25 when dependencies and deployment targets support it. Java 21 remains a supported choice. Prefer Maven when there is no existing build convention.
- **Spring applications:** use the project's Spring Boot dependency management. Choose a database and persistence model only when required.
- **Tests:** follow the project's JUnit Jupiter and Mockito versions. [JUnit 6](https://docs.junit.org/current/user-guide/) requires Java 17 or later at test runtime; it does not require migrating an existing JUnit 5 suite.

## Spring Boot Rules

For Spring Boot–specific rules — dependency injection, layered architecture, API design, error handling, validation, and code style — see [`references/spring-boot-rules.md`](references/spring-boot-rules.md).

## Desktop Applications

For local, primarily single-user Java desktop applications, use the proportional design, Swing/EDT, WebView, GraalJS, FlatLaf, and HiDPI guidance in [`references/desktop-apps.md`](references/desktop-apps.md). Project context and demonstrated risk override public-server defaults; this never weakens credential secrecy, OAuth correctness, user-data integrity, or EDT safety.

## Formatting

Follow the repository's formatter and CI checks first. For settings they leave open, use:

1. **Applicable `.editorconfig` files** for indentation, line endings, and charset.
2. **IDE code style settings** — check for exported scheme files:
   - IntelliJ IDEA (preferred): `.idea/codeStyles/`, `*.xml` schemes, or `Project.xml`
   - Eclipse: `.settings/org.eclipse.jdt.core.prefs` or a `.xml` formatter profile
3. **Local conventions** from representative files for any remaining choices, such as import order and wrapping.

Never impose personal formatting preferences. The goal is consistency with what is already there.

## Testing

For test authoring, use **write-tests** when available. For JUnit suites, read its `references/junit.md`. For coverage analysis, use **test-coverage** if available. Resolve each companion by name through the host, not by assuming adjacent directories. If a companion is missing, follow the rules below, the module's build configuration, and its existing tests.

**Assertions**
- Prefer AssertJ in suites that use it. Follow the established assertion library elsewhere; do not add a dependency just to change assertion style.

**Naming**
- Test methods: `{methodName}_{precondition}_{expectedOutcome}`
- `@DisplayName`: human-readable sentence describing the scenario; never echo the method name
- The instance of the class under test: always `subject`

**Structure**
- Construct the subject explicitly when that makes required dependencies or their order clearer. Use `@InjectMocks` when Mockito can inject the intended collaborators unambiguously.
- Prefer `var` for locals initialized by a constructor or builder call
- Extract expected values into named constants only when they appear in multiple test cases; inline single-use values

**Scope**
- Focus on business logic and application-owned contracts. Skip generated accessors and framework internals. Test entity invariants, DTO serialization, configuration binding, custom queries, and transaction behavior when they carry application-specific risk.
- Use a focused Spring test slice where it exercises the contract. For dialect-specific queries, constraints, or locking, use the relevant database engine. An H2 test alone cannot prove PostgreSQL behavior.
- For desktop applications, also test application-owned EDT, lifecycle, persistence, theme, rendering, and fallback behavior as described in [`references/desktop-apps.md`](references/desktop-apps.md); do not duplicate native-library test suites

## Security

- Never hardcode credentials, secrets, or tokens — use an appropriate external credential source or secure application-owned store
- Validate and sanitize data at real trust boundaries, especially remotely supplied commands, paths, markup, and URLs
- Apply OWASP best practices to public web services and other exposed network boundaries — injection, broken access control, and insecure design are never acceptable
- Keep security concerns consistent across the stack; a secure API means nothing if the service layer bypasses it
- For local single-user desktop applications, apply the proportional threat-model guidance in [`references/desktop-apps.md`](references/desktop-apps.md) instead of importing server-grade assumptions by default
