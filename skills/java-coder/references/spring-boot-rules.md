# Spring Boot Rules

**Dependency Injection**
- Always use constructor injection — never field injection (`@Autowired` on fields)

**Architecture**
- Keep controllers focused on transport concerns. Put business rules in application or domain code and persistence details in the data-access layer.
- Prefer `Controller → Service → Repository` when those responsibilities are distinct. Preserve established alternatives such as a controller calling a use-case handler. Do not insert a pass-through service just to complete the chain.

**API Design**
- Follow RESTful conventions for endpoint naming, HTTP methods, and status codes
- Use DTOs for all request/response payloads — keep them separate from JPA entities
- Default to Java records for DTOs; only use classes when mutability is required
- When Jackson is already used, prefer annotated DTOs for incoming JSON events with stable schemas, following established binding conventions rather than hand-written field-by-field tree traversal.
- Preserve independent handling of malformed entries when the event contract requires it. Keep `JsonNode` or tree parsing for genuinely dynamic content or boundaries deliberately bound separately.

**Error Handling & Validation**
- Centralize exception handling with `@ControllerAdvice`
- Declare constraints with Bean Validation annotations (`@NotNull`, `@Size`, etc.)
- Return `Optional<T>` from methods that may produce no result; avoid returning `null`

**Code Style**
- Use streams for clear transformations. Keep loops when they express control flow or side effects more directly.
- For Lombok usage (`@RequiredArgsConstructor` on Spring components, `@Slf4j`, `@Builder`, `@NonNull`, etc.), see the **Lombok** section in `SKILL.md`

## Version and configuration checks

- Check the Boot version, managed dependencies, and configured mapper before changing JSON binding. [Boot 4 prefers Jackson 3](https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide), but Jackson 2 can coexist. Jackson 3 still uses `com.fasterxml.jackson.annotation` for annotations. Do not rewrite package names mechanically.
- Respect the nullability contracts of the installed APIs, including JSpecify annotations in Boot 4. Check behavior for missing and explicit null fields when changing binding.
- Group related settings in `@ConfigurationProperties`. Validate required settings at startup using the project's validation mechanism.

## Transactions and persistence

- Place transactions around the operation that must succeed or fail together. Verify rollback rules for the exceptions that can escape it. In [default proxy mode](https://docs.spring.io/spring-framework/reference/data-access/transaction/declarative/annotations.html), calling an annotated method on `this` does not apply its transaction advice.
- Keep slow remote calls outside database transactions where the consistency contract permits. Do not move side effects across a commit without checking failure and retry behavior.
- Check query counts when traversing associations. Choose a fetch plan for the actual result, preserve deterministic ordering for pagination, and enforce integrity with database constraints. Consider optimistic locking when concurrent edits could overwrite one another.

## API and operational behavior

- Authorize the operation on the requested resource. Preserve the public error schema; use `ProblemDetail` where the API supports it. Keep internal exceptions and sensitive values out of responses.
- Set outbound timeouts according to the request budget. Retry only transient failures when repetition is safe. Preserve cancellation and log safe diagnostic context, such as a correlation ID, rather than request bodies.
