# Refactoring techniques

Pick a technique that addresses the specific maintenance problem. The examples are pseudocode, not automatically equivalent rewrites. Check evaluation order, state, and failure behavior in the actual language.

## Make intent visible

| Technique | Before → after | When it helps and what to check |
|---|---|---|
| Rename | `n` → `remainingAttempts` | The name obscures the unit or role. Check whether a field name is serialized, reflected, or part of a public API. |
| Extract a function | A nested eligibility branch → `canSubmit(order)` | A coherent rule obscures the surrounding flow. Keep it local if only one caller needs it. Avoid passing half the caller's state into a helper. |
| Inline a function | `resolveName(u)` → `u.name` | The wrapper only forwards a property. Check for overrides, normalization, lazy loading, or a compatibility boundary. |
| Name an expression | `now >= expiresAt` → `expired = now >= expiresAt` | The name explains a decision. Preserve the comparison at equality and the point at which the clock is read. |
| Remove a temporary | `result = format(x); return result` → `return format(x)` | The temporary adds no meaning. Keep it if it captures a value once or explains a conversion. |

## Simplify control flow

Guard clauses can expose the main path:

```text
before                          after
if active:                      if not active: return Disabled
    if valid: return submit()   if not valid: return Invalid
    return Invalid              return submit()
return Disabled
```

The disabled case still wins when both conditions fail. Check that early returns do not skip cleanup, logging, or a required final step.

Consolidate conditions that express one rule. For example, two consecutive guards returning `Denied` can become `if blocked or expired: return Denied` when the language short-circuits in the same order. Keep them separate if the reasons require different audit events.

Do not automatically trade loops for streams, conditionals for polymorphism, or callbacks for asynchronous functions. Check short-circuiting, evaluation time, error handling, and cancellation. Prefer the form that exposes the rule with fewer hidden steps.

## Put responsibilities where they belong

- **Separate a query from a mutation.** A private `readAndMarkSeen()` can become `read()` followed by `markSeen()` if the two decisions are independent. Keep them together when atomicity matters or when splitting them changes what happens on failure.
- **Move a rule to its owner.** Replace repeated inspection of order fields with `order.canShip()` when the order owns that rule. Keep caller-specific permission checks at the appropriate boundary.
- **Remove an unnecessary layer.** Replace `service → forwarding helper → client` with `service → client` only if the helper owns no adaptation, transaction, policy, or supported interface.
- **Separate unrelated responsibilities.** Move formatting out of a calculation when the same calculation serves distinct outputs. Preserve rounding, locale, and when conversion occurs. Start with a local function, not a new subsystem.
- **Reuse an existing primitive.** Replace a custom membership scan with a collection's membership operation only if equality, missing values, and iteration effects match. Do not introduce a new dependency for a cosmetic rewrite.

## Decide whether to share code

Ask whether both sites should change together for the same reason.

- **Same rule:** checkout and invoice generation use the same contractual rounding rule. Put the calculation in one named function and check both callers at a rounding boundary.
- **Same operation:** two paths decode the same record format. Reuse the existing decoder if both expect the same invalid-input behavior.
- **Similar code, different rules:** billing and shipping addresses currently require the same fields. Keep their policies separate if the requirements are independent. A shared validator with caller-specific switches can be harder to understand than the original duplication.

If sharing requires unrelated flags, a new dependency direction, or changes to a public API, reconsider the local alternative before expanding scope.
