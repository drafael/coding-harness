# Authorization and API security

Identify the principal, the requested operation, the resource owner or tenant, and the applicable policy. Authentication establishes identity. A valid identifier locates an object. Neither grants permission.

## Find the enforcement point

Check shared middleware, service policy and database restrictions before asking for another check. Confirm which routes, workers and internal callers use the policy. A hidden UI action is not enforcement.

| Decision | What to verify |
|---|---|
| Function | Is this role allowed to invoke this operation, including administrative and bulk variants? |
| Object | Does the decision cover the actual item and tenant, including reads, search results and exports? |
| Property | Which fields may this actor see or change? Map allowed input fields and filter responses separately. |
| State | Is the transition permitted now? Check ownership changes, revoked privileges, cached decisions and queued work. |
| Delegation | Does a service act for itself or on behalf of the caller? Propagate only the identity and authority required. |

Base decisions on authenticated context and trusted policy data. A tenant selector may identify a requested tenant, but it does not establish membership. Keep authorization consistent with the protected read or write when concurrent changes matter.

## Check API contracts that affect this operation

- **Business flows:** enforce permitted state transitions and duplicate handling. For a payment retry, check the resulting charge, not only the response status.
- **Resource use:** consider request, batch, pagination and downstream costs where exposure warrants it. Use service capacity and expected workloads to justify limits.
- **Webhooks:** apply the provider's supported authenticity and freshness checks before processing. Handle legitimate retries without duplicating effects.
- **Third-party responses:** validate expected fields and ownership at the receiving boundary. An authenticated provider is not authorized to change arbitrary local state.
- **Versions:** check that older supported endpoints and background jobs preserve the same policy. Confirm actual routing before reporting an obsolete endpoint as exposed.

## Example: verify invoice access

Use synthetic identities and records in an isolated test. Establish that an authorized user can edit a permitted field. Check that an unrelated user cannot read or update the invoice and that an ordinary editor cannot change its owner. Confirm the stored record and any downstream work, not just the HTTP status.

If a mock supplies the policy decision, the check establishes how the caller responds, not whether the real policy grants the right access.

Sources: [OWASP API Security Top 10:2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/), [Authorization](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) and [IDOR Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Insecure_Direct_Object_Reference_Prevention_Cheat_Sheet.html).
