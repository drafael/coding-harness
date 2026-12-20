# Language-specific security

Use only the rows relevant to the actual executor. Confirm behavior against the installed library, runtime and build settings. These are questions about controls, not findings based on syntax.

## Managed applications

| Runtime | What to establish |
|---|---|
| Java and Kotlin | Follow the project's Java guidance. Check actual framework authorization, data binding, serializer type selection and XML parser settings. A JSON conversion alone does not constrain accepted types. For XML, account for external entities, DTDs, schemas and resource access in the specific parser. |
| Scala | Check the parser actually used by the application, including JVM configuration and library defaults. A setting on an unrelated factory cannot affect parsing. |
| JavaScript and TypeScript | Follow project guidance for browser, Node, Bun or desktop boundaries. Runtime checks must constrain incoming values and allowed update keys. A type assertion or null prototype alone does not validate fields or authorize changes. |
| C# | Prefer data-only contracts. Check runtime version, converter behavior and accepted polymorphic types. Switching serializers does not establish safe settings. |
| Python | Restrict serialized input to the expected data model. Do not load untrusted pickle data. A JSON decoder establishes syntax, not shape, ownership or acceptable processing cost. |
| PHP | Use [password_verify](https://www.php.net/manual/en/function.password-verify.php) for a password and its stored password hash. [hash_equals](https://www.php.net/manual/en/function.hash-equals.php) compares strings and does not perform password verification. Prefer explicit route mappings to paths selected by input. |
| Ruby | Check permitted update fields and object authorization separately. Verify YAML loader behavior against the installed Psych version and permitted classes. |
| Elixir | Map external values to a fixed set of supported atoms. An existing atom may still be outside the operation's allowed set. Check table access and ownership. |

## Native and client code

| Runtime | What to establish |
|---|---|
| C and C++ | Prefer bounded representations with explicit length and ownership. Check return values, truncation and termination. [strncpy](https://man7.org/linux/man-pages/man3/strncpy.3.html) may leave the destination without a terminating null byte. Reserving space alone does not write it. |
| Rust | Check ownership and preconditions at unsafe and FFI boundaries. Choose checked, saturating or wrapping arithmetic according to the contract, not the assumed build profile. |
| Go | Use context-aware HTML templates. Mark content trusted only when its origin justifies that decision. Synchronize all accesses to shared invariants, not just one write. |
| Swift | Validate external values before use. Handle missing data without crashing and keep format templates separate from values. |
| Dart and Flutter | Verify platform-channel calls and actual storage, backup and access policies on each target. A storage package name does not establish protection. |

## Scripts and data tools

- **Shell and PowerShell:** separate commands from data, quote arguments as required by the host and constrain option interpretation. Check the authorized target before changing files. Quoting alone does not confine a path.
- **Perl:** use explicit file modes and separate paths. Treat user-supplied search text as literal unless patterns are part of the contract.
- **R:** avoid evaluating external data as code. A filename pattern alone does not establish filesystem containment.
- **Lua:** restrict capabilities exposed to scripts. A reduced global namespace alone is not evidence of process isolation.
- **SQL:** use the driver's binding API for values. Map structural choices such as sort order to supported expressions. Check permissions on the executing database principal and the actual query scope.

For another environment, identify the component that interprets the data and verify its documented defaults and active settings. Report a missing version or configuration when it changes the answer.
