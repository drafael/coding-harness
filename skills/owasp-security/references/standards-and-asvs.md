# Standards and ASVS

Select the source that answers the question. A risk category describes what might go wrong. A verification requirement states what to check. Implementation advice explains one way to meet it.

- [OWASP Top 10:2025](https://owasp.org/Top10/2025/) and [API Security Top 10:2023](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) organize web and API risks. Neither is a compliance checklist.
- [ASVS 5.0.0](https://github.com/OWASP/ASVS/releases/tag/v5.0.0_release) defines verifiable application requirements. Use the release artifact, not the moving development build.
- [OWASP Cheat Sheet Series](https://cheatsheetseries.owasp.org/) gives implementation guidance. Check the actual library version and deployment.
- [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) covers authentication and authenticator management. Apply it when it governs the system. Do not equate NIST assurance levels with ASVS levels.

## ASVS 5.0.0 chapter map

| Chapters | Subjects in order |
|---|---|
| V1–V3 | Encoding and Sanitization; Validation and Business Logic; Web Frontend Security |
| V4–V5 | API and Web Service; File Handling |
| V6–V8 | Authentication; Session Management; Authorization |
| V9–V10 | Self-contained Tokens; OAuth and OIDC |
| V11–V12 | Cryptography; Secure Communication |
| V13–V15 | Configuration; Data Protection; Secure Coding and Architecture |
| V16–V17 | Security Logging and Error Handling; WebRTC |

## Evaluate a requirement

1. Identify the application boundary, requested level and release. Use the [versioned identifier format](https://owasp.org/www-project-application-security-verification-standard/). Do not transfer identifiers across editions by number.
2. Include applicable requirements at the target level and below. Read each condition, including stronger conditions for higher levels. Explain exclusions. Report a tailored subset as a subset.
3. Match each requirement to evidence. Record the configuration, policy, source, test or operational evidence actually examined. Redact sensitive values.
4. Report **met** or **not met** only when the evidence supports it. Distinguish **not applicable** (give the reason) from **not assessed** (name the missing check). Separate exceptions from compliance.

| Requirement | Minimum level | Example interpretation |
|---|---|---|
| v5.0.0-2.1.1 | L1 | Inspect the documented input validation rules. A validator alone does not establish documentation. |
| v5.0.0-6.2.1 | L1 | User-set passwords require at least 8 characters. A minimum of 15 is strongly recommended. A stricter local policy is a separate criterion. |
| v5.0.0-6.2.4 | L1 | At registration or password change, check at least the top 3,000 passwords matching the application's policy. |
| v5.0.0-6.2.12 | L2 | Check passwords against a breached-password set at registration or change. A common-password list alone does not establish this. |
| v5.0.0-7.2.3 | L1 | If sessions use reference tokens, verify uniqueness, cryptographically secure generation and at least 128 bits of entropy. Token length alone is insufficient. |
| v5.0.0-8.2.2 | L1 | Verify explicit permission for the particular data item. Authentication alone does not establish access. |

These are summaries, not the complete standard. Checked against the [released English CSV](https://github.com/OWASP/ASVS/releases/download/v5.0.0_release/OWASP_Application_Security_Verification_Standard_5.0.0_en.csv) on 2026-12-20. If the requested edition is unavailable, explain which mappings remain unchecked rather than guessing.
