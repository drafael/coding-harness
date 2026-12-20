# Authentication and sessions

Determine who verifies identity and who issues sessions. A service that relies on an identity provider may have no local password store. Check its integration instead of imposing a second password policy.

## Passwords

Name the governing policy. A recommendation under one standard may be mandatory under another.

| Source | Password length |
|---|---|
| [ASVS 5.0.0](https://github.com/OWASP/ASVS/releases/tag/v5.0.0_release), v5.0.0-6.2.1 (L1) | At least 8 characters for user-set passwords. A minimum of 15 is strongly recommended. |
| [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html), password verifiers | At least 15 characters for single-factor use. A minimum as low as 8 is permitted only when the password is used exclusively as part of MFA. |

- Check registration, change and reset paths. Distinguish common-password screening from breached-password checks. Do not send plaintext credentials to screening services.
- Allow password managers and paste. Avoid arbitrary composition rules and scheduled changes without evidence of compromise or an applicable requirement. Do not silently truncate passwords.
- Apply rate controls to the relevant authentication and recovery operations. Consider legitimate retries and denial of access to the account owner.

## Storage and migration

Follow the [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and the installed library's current guidance. Prefer Argon2id, or scrypt if Argon2id is unavailable. Use a compliant implementation of PBKDF2 where required. Treat bcrypt as a legacy choice and account for its input-length limitations.

Use the library's salt generation, encoded parameters, verification and upgrade checks. Choose supported costs that meet policy and fit measured authentication capacity. Keep old hashes verifiable during rollout. Check that older instances can read new hashes before enabling writes. Never log passwords, recovery codes or hashes.

## Authentication and recovery

- Prefer supported phishing-resistant options such as passkeys where appropriate. Verify the identity provider's assurances rather than inferring MFA from a button or a token's presence.
- Protect factor enrollment, replacement, account recovery and sensitive profile changes. Require fresh proof when the action warrants it. Avoid disclosing account existence in public recovery responses.
- Bind recovery artifacts to the account and purpose. Check expiration, single use and invalidation after success. Define what happens to existing sessions and notify the owner through an established channel.

## Sessions and tokens

- Rotate session identifiers after authentication and relevant privilege changes. Check idle and absolute expiry, logout, account disablement and revocation at the enforcing service.
- **Reference tokens:** v5.0.0-7.2.3 (L1) requires unique, cryptographically generated session reference tokens with at least 128 bits of entropy. Prefer framework-managed sessions.
- **Self-contained tokens:** use a maintained verifier with the expected token type, issuer, audience, signature policy and time constraints. Decoding is not verification. Check how long a revoked privilege can remain effective.
- **OAuth and OIDC:** use the provider's supported flow and library. Check redirect binding, PKCE, state and nonce as applicable. Keep access, identity and refresh tokens distinct. Check refresh rotation and invalidation against provider policy.
- **Cookies:** choose Secure, HttpOnly, SameSite, host and path settings for the actual application and sign-in flow. Protect state changes against cross-site requests when the browser sends credentials automatically.

For a logout claim, check a permitted operation before logout and its denial with the old session afterward using an isolated fixture. Clearing a local cookie alone does not establish server-side invalidation.

Further guidance: [Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) and [Session Management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).
