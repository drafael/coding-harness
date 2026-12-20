# Data protection and logging

Start with the value and the people or services allowed to see it. Follow copies through requests, storage, caches, backups, exports, browser state, telemetry and build artifacts as relevant. Avoid collecting data that the operation does not need.

## Credentials and protected data

- Use an existing secret store, workload identity or protected platform facility. Prefer scoped, short-lived credentials. An environment variable is a delivery mechanism, not proof that a secret stays private.
- Check inherited process environments, configuration dumps, frontend bundles, test snapshots and CI artifacts. Do not print secrets while checking for disclosure. Use synthetic markers.
- Use established protocols and libraries for transport and storage. Check peer verification, access to keys, rotation, recovery and retention against the protected asset. Do not design custom cryptography.
- If a credential is exposed, report the location without repeating the value. Recommend revocation or rotation through the authorized owner and assess retained copies. Removing one occurrence is insufficient. Do not rotate credentials without approval.

## Separate audiences

| Audience | What belongs there |
|---|---|
| Caller | Stable status, safe explanation and support identifier where useful. Preserve expected errors rather than turning every failure into an internal error. |
| Operator | Event type, outcome, time, correlation ID and approved diagnostic fields. Restrict access and retention for detailed traces. |
| Security or audit team | Relevant actor and resource identifiers, decision, policy context and outcome. Protect record integrity and route actionable events to an owner. |

Log significant events at the layer that understands them. Avoid recording the same exception at every layer. Use structured fields, sanitize untrusted control characters and omit credentials, session tokens and unnecessary personal data. Check that logging failure does not grant access or discard a required audit guarantee.

## Check the rendered output

For a failed operation, use a synthetic marker in the exception text. Capture the public response and configured log output. Assert that both exclude the marker where required, while the intended event and correlation ID remain available.

In Python, [logger.exception](https://docs.python.org/3/library/logging.html#logging.Logger.exception) adds exception information automatically. Removing the exception from the message alone does not remove it from the traceback. For a general log that must not contain exception details, record approved fields without attaching the exception:

```python
logger.error("Authorization service unavailable, request_id=%s", request_id)
```

Use an approved request ID. Inspect any extra fields the logging platform attaches. A captured local stream does not establish what a collector, crash reporter or downstream export retains.

Sources: [OWASP Logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html), [Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html) and [Cryptographic Storage](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html).
