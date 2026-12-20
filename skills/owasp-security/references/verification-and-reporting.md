# Verification and reporting

A useful finding tells the reader what decision to make and why. Do not require a progress checklist or a fixed report for every question.

## Establish the boundary

1. Name the requested control and the behavior it must preserve. Identify the relevant revision, actor, environment, policy and deployment assumptions.
2. Inspect the effective control, including shared middleware, platform defaults and downstream enforcement. A missing local check may be intentional. A policy declaration does not establish that it is active.
3. Prefer an existing focused check. Use a local isolated fixture, approved synthetic identities and independent state. Avoid real credentials, external targets and production data. Do not change security controls or add production hooks to make a test possible.
4. Confirm permitted behavior still works. For a denial, inspect protected state, side effects and observable output. An error before the policy runs is inconclusive. Compare equivalent baseline and target conditions when attributing a regression.
5. Check for unintended changes, including to files already modified before the check. Remove only owned resources. Report cleanup gaps without overwriting the user's work.

If verification would require additional authority, stop at that boundary. Explain what is known, which observation is missing and the smallest safe way to obtain it.

## Distinguish three judgments

**Evidence** describes the basis for a claim. Use the relevant labels, not a score.

- **Verified:** a direct check establishes the claim within the stated boundary.
- **Documented:** a named standard, policy or versioned contract states the expected behavior.
- **Supported:** inspected code or configuration supports the claim but does not establish execution.
- **Inferred:** the conclusion depends on an assumption. State it.
- **Unknown:** the necessary evidence is missing.

**Severity** describes credible impact and exposure. Follow the project's definitions. Otherwise reserve critical for severe, credible compromise of essential controls, high for substantial exposure under realistic conditions, medium for meaningful but constrained impact and low for limited consequences. Treat hardening without an established defect as informational. Do not infer severity from a category, count of matches or scanner rating.

**Disposition** tells the reader what to do. Report a confirmed issue when the evidence establishes a violated requirement. Use *needs verification* for a material missing observation and *decision required* for a disputed policy. Keep optional defense in depth separate. Mention a cleared concern only when it answers the question.

## Examples

- **Confirmed:** “The captured general log contains the synthetic value from the exception. The response omits it. Record only approved event fields and check the formatted log again.” This does not establish exposure in production.
- **Needs verification:** “The handler delegates access to a shared policy. The test replaces that policy with a stub. Check the real policy with an authorized and an unrelated account before drawing a conclusion.”
- **Cleared within scope:** “The isolated test allowed the owner to update the record and denied the unrelated user without changing stored state. It did not exercise the bulk endpoint.”

For substantive findings cite the relevant file and line, applicable requirement, evidence and limitations. Preserve conflicts rather than picking a convenient result. Redact secrets and personal data from commands, outputs, reports and attachments.
