# Tracing an impact path

Use this guide when the next consumer is not obvious from the diff. Start with the smallest example that behaves differently before and after the change.

## Find the next link

| If this changed | Look for | Check the consequence |
|---|---|---|
| Return value, exception, or default | Callers, wrappers, overrides, and fallback branches | Does the caller expose a different result or skip a required action? |
| Name used as data | Serialized keys, reflection, configuration, templates, and generated clients | Does the actual reader still find the value? |
| Dependency or build configuration | Resolved versions, active profiles, tasks, packaging, and shipped metadata | Does the relevant build execute different code or ship a different artifact? |
| Registration or routing | Dependency injection, plugin discovery, dispatch tables, and event subscriptions | Which implementation receives the request in the affected configuration? |
| State or timing | Owners, asynchronous work, retries, cancellation, cleanup, and caches | Can work finish after its owner stops, or can an old value outlive the change? |
| Stored or transmitted representation | Writers, readers, retained records, and independently released consumers | Which supported reader first sees the incompatible value? |

Look in both directions. A changed reader may mishandle data written before deployment. A changed writer may affect a consumer that never imports the edited module.

## Distinguish reachability from similarity

Suppose an internal field changes from `customerId` to `accountId`. A text search finds no references outside the producer.

1. Inspect the serializer and relevant configuration. An explicit mapping may preserve the original wire key.
2. Check what the producer actually emits for a representative input. If the key is unchanged, the rename alone does not establish a wire break.
3. If the key changed, locate a supported reader or schema that requires the old key. Trace how it handles an absent field: rejection, a default, or silent data loss.
4. Exercise that reader with the changed payload when safe. If only the schema is available, report the contract difference separately from the unobserved runtime effect.

Do not turn a likely consumer into a named affected system without evidence. A public contract can still establish an incompatibility even if the consumer's source is unavailable.

## Decide where to stop

Follow another link when it could change the impact, the affected population, or the check needed. An adapter that preserves the contract can end one path without clearing another. For example, a stable HTTP response does not establish that an event from the same operation is unchanged.

Report the first unsupported link and the specific evidence needed to continue. Do not use a fixed dependency depth or enumerate every reachable file.
