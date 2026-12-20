# OWASP security

Use [`owasp-security`](SKILL.md) to review a security control, implement a safeguard or check a specific requirement. Name the behavior you want to protect and the context that matters. You can invoke it directly in Pi with `/skill:owasp-security`.

## Example requests

- “Review the invoice update for tenant isolation. Authorization is in the shared service.”
- “Implement password recovery using our existing identity provider.”
- “Check session revocation against ASVS 5.0.0 Level 2. Separate what the tests show from what needs deployment evidence.”
- “Which part of our agent should authorize a file write after a tool changes the proposed destination?”

For general code review, ask for a review of the diff. For security work, specify the control or trust boundary. A review is not permission to apply fixes, test external services or publish findings. Use synthetic examples instead of sharing credentials or personal data.

## Choosing and maintaining sources

Use the [OWASP Top 10](https://owasp.org/Top10/2025/) to organize web risks and [ASVS](https://owasp.org/www-project-application-security-verification-standard/) for verifiable requirements. A focused check cannot certify an application.

When updating guidance, check the stable release and record the edition. Compare cited identifiers, levels and conditions with the released text. Check examples against the relevant runtime and distinguish project policy from the standard. Recheck links and related guidance when a source changes.

## Origin and license

Adapted from [agamm/claude-code-owasp](https://github.com/agamm/claude-code-owasp) by **agamm**, originally at `.claude/skills/owasp-security/SKILL.md`. This repository maintains its own adaptation. See the retained [MIT license](LICENSE). [OWASP](https://owasp.org/) publishes the security guidance.
