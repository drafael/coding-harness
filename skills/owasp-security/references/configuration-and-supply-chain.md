# Configuration and software delivery

A build plugin can access release credentials even when its code never ships. A runtime library may be absent from the deployed artifact. Check both claims against the relevant evidence.

## Effective configuration

- Trace defaults, overrides, environment selection, build profiles and deployment templates. Distinguish a repository default from a live setting. Do not dump environment variables or fetch deployed secrets.
- Check debug features, administrative endpoints, default accounts, network exposure, proxy trust and permissions where applicable. Establish how missing or invalid settings affect startup and access.
- For infrastructure definitions, distinguish the declared policy, generated plan and effective deployment. Do not apply changes to prove a configuration claim.

## Follow the artifact

| Stage | Relevant evidence |
|---|---|
| Selection | Package identity, registry, provenance, maintainer changes, supported versions and direct or transitive inclusion. |
| Acquisition | Resolved versions, lockfile, checksums, signatures and registry policies. An integrity match does not establish that the selected code is trustworthy. |
| Build | Active Maven or Gradle plugins and profiles, npm or Bun lifecycle scripts, build tools, generated code and caches. Treat plugins and scripts as executable, including during validation. |
| CI and release | Which revision supplies scripts or actions, what triggers them, which permissions and secrets they inherit, and how untrusted contributions are separated from publishing. |
| Distribution | Packaged contents, signatures, provenance, update verification and retained metadata. Check required inventories, notices and software bills of materials against the shipped version. |
| Update | Trusted origin, signature enforcement, supported rollback and compatibility. Operating-system code signing and updater metadata verification establish different things. |

## Triage a dependency advisory

1. Match the authoritative advisory to the actual package, resolved version and affected range. Check vendor backports and local patches.
2. Determine whether the affected feature runs in development, CI, packaging or production. Identify the required configuration and who can supply relevant data. A missing runtime path does not rule out build exposure.
3. Separate confirmed applicability from unavailable evidence. Record applicable organizational patch requirements even if immediate exposure is limited.
4. Recommend the smallest supported fix or mitigation. Check compatibility, transitive changes and the validation needed after an upgrade. Do not silently override versions, suppress a warning or change lockfiles.

Prefer existing manifests, build records and sanitized reports. A package-manager audit may send dependency information to a service. Verify permission before using it. Never upload private manifests or trigger workflows just to complete a review.

Source: [OWASP Software Supply Chain Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Software_Supply_Chain_Security_Cheat_Sheet.html).
