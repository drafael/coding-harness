# Apache Commons Lang 3

If **Apache Commons Lang v3+** is already on the classpath, use it heavily and actively across the codebase. Do **not** add it as a new dependency — only leverage it when already present.

- Replace manual blank/null checks with `StringUtils`:
  - ✅ `StringUtils.isNotBlank(str)` | ❌ `str != null && !str.isBlank()`
  - ✅ `StringUtils.isBlank(str)` | ❌ `str == null || str.isBlank()`
  - ✅ `StringUtils.isNotEmpty(str)` | ❌ `str != null && !str.isEmpty()`
  - ✅ `StringUtils.isEmpty(str)` | ❌ `str == null || str.isEmpty()`
  - ✅ `StringUtils.defaultIfBlank(str, fallback)`, `StringUtils.trimToNull(str)`, `StringUtils.trimToEmpty(str)` for common transformations
- Use `ObjectUtils` or `ArrayUtils` where they match the contract. `CollectionUtils` belongs to Commons Collections, not Commons Lang.
- Use `ObjectUtils.isEmpty(collection)` for null-or-empty collection checks:
  - ✅ `if (ObjectUtils.isEmpty(items)) { ... }`
  - ❌ `if (items == null || items.isEmpty()) { ... }`
- Use `ObjectUtils.firstNonNull(configuredEndpoint, environmentEndpoint, defaultEndpoint)` for values already computed. Method arguments are evaluated before the call. Keep a guarded lookup when later candidates perform work, can fail, or have side effects:

```java
Color color = UIManager.getColor("A");
if (color == null) {
    color = UIManager.getColor("B");
}
```

- Keep simple ternary fallbacks such as `value != null ? value : fallback`.

**Comparison and search** — [`Strings`](https://commons.apache.org/proper/commons-lang/apidocs/org/apache/commons/lang3/Strings.html) is available from Commons Lang 3.18.0. Check the resolved version and the exact deprecated overload before using the table. For example, `StringUtils.indexOf(text, codePoint)` with an `int` has no matching `Strings.CS.indexOf` overload in 3.18.0. The search examples below use text arguments.

| ❌ Deprecated `StringUtils` | ✅ Use instead |
|---|---|
| `StringUtils.equals(a, b)` | `Strings.CS.equals(a, b)` |
| `StringUtils.equalsIgnoreCase(a, b)` | `Strings.CI.equals(a, b)` |
| `StringUtils.compare(a, b)` | `Strings.CS.compare(a, b)` |
| `StringUtils.compareIgnoreCase(a, b)` | `Strings.CI.compare(a, b)` |
| `StringUtils.contains(a, b)` | `Strings.CS.contains(a, b)` |
| `StringUtils.containsIgnoreCase(a, b)` | `Strings.CI.contains(a, b)` |
| `StringUtils.startsWith(a, b)` | `Strings.CS.startsWith(a, b)` |
| `StringUtils.startsWithIgnoreCase(a, b)` | `Strings.CI.startsWith(a, b)` |
| `StringUtils.endsWith(a, b)` | `Strings.CS.endsWith(a, b)` |
| `StringUtils.endsWithIgnoreCase(a, b)` | `Strings.CI.endsWith(a, b)` |
| `StringUtils.indexOf(a, b)` | `Strings.CS.indexOf(a, b)` |
| `StringUtils.indexOfIgnoreCase(a, b)` | `Strings.CI.indexOf(a, b)` |
| `StringUtils.lastIndexOf(a, b)` | `Strings.CS.lastIndexOf(a, b)` |
| `StringUtils.lastIndexOfIgnoreCase(a, b)` | `Strings.CI.lastIndexOf(a, b)` |
| `StringUtils.equalsAny(s, ...)` | `Strings.CS.equalsAny(s, ...)` |
| `StringUtils.equalsAnyIgnoreCase(s, ...)` | `Strings.CI.equalsAny(s, ...)` |
| `StringUtils.replace(text, search, repl)` | `Strings.CS.replace(text, search, repl)` |
| `StringUtils.replaceIgnoreCase(text, search, repl)` | `Strings.CI.replace(text, search, repl)` |
| `StringUtils.replaceOnce(text, search, repl)` | `Strings.CS.replaceOnce(text, search, repl)` |
| `StringUtils.replaceOnceIgnoreCase(text, search, repl)` | `Strings.CI.replaceOnce(text, search, repl)` |
| `StringUtils.removeStart(s, p)` | `Strings.CS.removeStart(s, p)` |
| `StringUtils.removeStartIgnoreCase(s, p)` | `Strings.CI.removeStart(s, p)` |
| `StringUtils.removeEnd(s, p)` | `Strings.CS.removeEnd(s, p)` |
| `StringUtils.removeEndIgnoreCase(s, p)` | `Strings.CI.removeEnd(s, p)` |
| `StringUtils.appendIfMissing(s, suffix)` | `Strings.CS.appendIfMissing(s, suffix)` |
| `StringUtils.appendIfMissingIgnoreCase(s, suffix)` | `Strings.CI.appendIfMissing(s, suffix)` |
| `StringUtils.prependIfMissing(s, prefix)` | `Strings.CS.prependIfMissing(s, prefix)` |
| `StringUtils.prependIfMissingIgnoreCase(s, prefix)` | `Strings.CI.prependIfMissing(s, prefix)` |

- Use `Strings.CS` for case-sensitive operations and `Strings.CI` for case-insensitive ones when the replacement preserves the existing contract.
- Keep non-deprecated `StringUtils` methods such as `isBlank` and `trimToNull`. Migrate only calls in scope; do not upgrade the dependency or sweep unrelated code.

**Validation in public APIs** — use `Validate` for argument validation in public methods, **except for non-`String` reference null-checks** (those belong to Lombok's `@NonNull` — see the Lombok section in `SKILL.md`):

```java
Validate.notBlank(strParam, "strParam should not be blank");
Validate.isTrue(amount > 0, "amount must be positive, got: %d", amount);
Validate.notEmpty(items, "items must not be empty");
```

- Always include a descriptive message identifying the parameter and the violated constraint
- Use `Validate` at the **entry points of public APIs** — do not pollute internal/private methods with redundant checks already enforced upstream
- ❌ **Never use `Validate.notNull(param, ...)` on a non-`String` reference parameter when Lombok is on the classpath** — use `@NonNull` on the parameter declaration instead. `Validate.notNull` is reserved for nulls that cannot be expressed at the parameter site (e.g., nested fields, values returned from a call)
- ✅ **If Lombok is *not* on the classpath**, `Validate.notNull(param, "param must not be null")` becomes the required fallback for non-`String` reference parameter null-checks — apply it consistently at public API entry points
