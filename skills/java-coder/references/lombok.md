# Lombok

Use Lombok where the affected module already relies on it and generated code makes the intent clearer. Do not add Lombok or adopt it just because it appears on the classpath. Check the build's annotation processor configuration, especially on JDK 23+ or modular builds. See [Lombok's Maven setup](https://projectlombok.org/setup/maven).

- Use it to reduce boilerplate, **not** to hide design — keep the intent visible
- **Constructors** — prefer `@RequiredArgsConstructor` on Spring components and any class with `final` dependencies instead of writing constructors by hand
- **Builders** — use `@Builder` when named arguments clarify construction, especially for optional values or complex test data. A record with four clear, required components can use its canonical constructor. Preserve required fields and defaults.
- **Logging** — use `@Slf4j` for loggers; `System.out.println()` is never acceptable in production code
- **JPA entities** — provide the public or protected no-argument constructor required by JPA. Prefer targeted annotations over blanket `@Data`. Review identity and hash stability across persistence, and keep lazy associations out of generated equality and string representations. Add an all-arguments constructor only when the domain requires it.
- **Sensitive fields** — add `@ToString.Exclude` to `password`, `ssn`, `apiKey`, `clientSecret`, `secretKey`, and similar to prevent accidental logging

## Public API null checks

- Determine which arguments are required from the API contract, including annotations, callers, and tests. Respect existing JSpecify or other nullability annotations. Static annotations and runtime checks serve different purposes.
- For required parameters, use Lombok's [`@NonNull`](https://projectlombok.org/features/NonNull) when its generated check matches the contract. It normally checks at method entry and throws `NullPointerException` by default. Constructor checks follow explicit `this(...)` or `super(...)` calls.
- Preserve validation order, exception types, and messages that callers rely on. Keep explicit checks when a generated check would change them. Do not duplicate checks.
- Leave nullable parameters nullable. For example, if a null timeout selects the default, adding `@NonNull` would prevent that fallback.
- Check for blank strings only when the domain disallows them. Without Lombok, follow the module's validation conventions, such as `Objects.requireNonNull` or an existing Commons Lang check.
