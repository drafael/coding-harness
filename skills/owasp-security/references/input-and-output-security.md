# Input and output security

Follow one value from its producer to the component that interprets it. Identify what the value means there. Validate its shape and business meaning at the trusted boundary, then use the appropriate destination API. Recheck when trust or interpretation changes, not at every internal call.

## Match the control to the destination

| Destination | What to check |
|---|---|
| Database | Bind values with the driver's parameter API. Choose identifiers from known columns. Check raw query fragments even when an ORM builds the rest. |
| HTML and scripts | Prefer text rendering and framework escaping. Use a maintained sanitizer with an explicit policy for intentional rich HTML. Treat URLs, attributes and scripts as different contexts. |
| Files and archives | Authorize the operation and destination. Resolve paths against the intended root. Account for symlinks, archive entries, concurrent changes and overwrites when containment matters. |
| Uploads | Verify the content expected by the consumer, not just a filename or declared type. Control storage, serving permissions and processing cost. |
| Processes | Prefer a native API. Otherwise choose a trusted executable, constrain the working directory and environment, and pass separate arguments. Validate allowed options and operands using the program's actual contract. |
| Outbound requests | Parse URLs. Restrict destinations and credentials to what the feature needs. Account for redirects, address resolution and network policy at connection time. |
| Structured data | Use a restricted data model and safe parser configuration. Check unexpected fields, type selection, external references, size and nesting where relevant. JSON alone does not enforce the schema. |

For example, bind the search text as a value. Map the requested sort key to a supported column. When displaying the results, render the search text as text. Each step protects a different interpretation.

## Browser and HTTP behavior

- Check cookie scope and cross-site request protections for state-changing operations that accept ambient credentials. Confirm that legitimate sign-in and cross-origin flows still work.
- Restrict cross-origin reads to intended origins and credential settings. CORS is not authorization. Content Security Policy complements safe rendering rather than replacing it.
- Bind redirects to approved destinations or internal route identifiers. Trust forwarded headers only from proxies that enforce the expected contract.
- Check response type, download disposition, caching and browser storage for sensitive or user-supplied content. Include client-side errors and telemetry when they carry the same values.

Use representative valid inputs as well as rejected cases. A parser test does not establish what a browser, database, filesystem or downstream program did with the result.

Sources: [OWASP Input Validation](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html), [XSS Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html), [OS Command Injection Defense](https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html) and [SSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).
