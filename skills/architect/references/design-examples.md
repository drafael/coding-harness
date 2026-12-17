# Design examples

These examples illustrate decisions, not a preferred architecture. The snippets are pseudocode. They have not been compiled or run.

## Derive a function from the call

A preview and an exporter must both choose the first available translation in the user's preferred order. A missing translation is normal. The caller, not the lookup, decides what to display.

```text
match = firstTranslation(translations, preferredLocales)
preview.show(match.text if match exists else placeholder)
```

That call needs a translation or an explicit absence:

```text
firstTranslation(byLocale: Map<Locale, Translation>,
                 preferences: List<Locale>) -> Optional<Translation>
```

Iterate the preference list and look up each locale in the map. Map iteration order does not determine the result. With preferences `[fr, en]`, choose French even if the map contains English first. If duplicates per locale are valid, a single value per key loses information. Resolve that rule before choosing the map.

This function needs no service or registry. If translations already arrive in a short list and the caller performs one lookup, a direct search may avoid building an index. Choose using the actual access pattern.

## Model outcomes the caller must distinguish

An importer either returns all accepted rows or rejects the batch with validation errors. A caller must not publish a rejected batch.

```text
match validate(batch):
    Accepted(rows)  -> publish(rows)
    Rejected(errors) -> showErrors(errors)
```

Require rows in the accepted result and errors in the rejected result. Unlike a success flag with two optional fields, these forms rule out a successful result with no rows field. Check external input at the parser; a result type does not validate bytes. If the product allows partial success, this two-outcome contract is insufficient. Establish what can be published before adding a third form.

## Move a rule to its owner

Suppose the web handler and a scheduled job both read an order, check that it is pending, and then mark it cancelled. If another writer can ship the order between the check and the update, moving the same two calls into a helper does not fix the race.

```text
outcome = orders.cancelIfPending(orderId)
```

Let the order operation own the transition. When the store supports it, a conditional update can check and write together. Define what a non-match means to each caller. A row count alone may not distinguish an unknown order from one already shipped. Verify the guarantee with competing writes before relying on it.

If the current system allows cancellation after shipment, rejecting it is a behavior change. Obtain agreement on the rule rather than presenting it as a refactoring.

## Reject a redundant layer

Consider `controller → facade → service → repository`. The facade forwards the request to the service without changing it.

Check what each boundary contributes. Keep the controller if it maps transport errors. Keep the service if it owns the transaction. If the facade has no separate contract, interceptors, or other responsibilities, propose a direct call instead. A published facade used by clients outside the release is a compatibility boundary, even if its body is one line.

## Extend a published call

Suppose existing callers use `listOrders(customer)`, and one new caller needs only open orders. If the existing API supports a status filter, reuse it. Otherwise consider a separate filtered call or a compatible overload that leaves old calls unchanged.

Check the old call against a customer with both open and closed orders. Verify the new call returns only open orders under the same ordering and paging rules. Filtering one page in the client can lose matches on later pages. For independent releases, check which call is available on older servers before choosing the rollout order.
