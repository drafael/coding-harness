# Verify and Show Evidence skill

Verifies consequential runtime claims through scoped execution: discovers available capabilities, runs safe isolated local checks, and uses explicitly approved endpoints, CI/CD, or cloud environments when needed. Official documentation and public source repositories add another evidence path without replacing or weakening local execution. Source-based findings stay linked to their supporting excerpts, URLs, dates, and applicable versions or commits.

## When to use

Use during planning, implementation, or review when runtime evidence is needed beyond code inspection or existing tests:

- Will this migration preserve existing data on the target database engine?
- Does the proposed transaction change prevent the reproduced concurrency failure?
- Does a running API behave as its OpenAPI/Swagger contract describes?
- Does an integration work in the approved test environment?

Also use for source-backed questions:

- Does the official documentation guarantee this behavior for the installed version?
- What does the upstream implementation do, and which release contains the relevant change?
- Do conflicting sources describe different versions or conditions, or is the disagreement unresolved?

Ordinary unit tests do not need a new environment. This is not a workstation-setup, deployment, load-testing, or security-scanning skill.

## Usage

Load `verify-and-show-evidence` through your agent's supported skill mechanism, then state the claim and any source or execution constraints. Include the relevant version, revision/artifact, target environment, and expected result when known. Do not paste credentials into the request.

Example requests:

- “Check this API guarantee against official documentation for our installed version. Show the supporting excerpt, source URL, document title, and date; mark unavailable dates unknown.”
- “Trace this behavior in the public upstream repository. Cite commit-pinned file/line links and explain whether that commit is included in our release. Do not run repository code.”
- “Compare these conflicting claims. Preserve both sources, excerpts, dates, and version context; do not silently pick one.”
- “Use verify-and-show-evidence to check this migration against an isolated instance of the project's database engine. Discover available local tools first; do not change my existing database.”
- “Reproduce the concurrent-update failure and check the proposed fix with controlled transactions in both arrival orders.”
- “Inspect the provided OpenAPI specification and propose requests that would verify this claim. Do not invoke endpoints yet.”
- “On the staging API I approved, verify the named lookup operation using the supplied synthetic record. Only the approved read operations are allowed.”
- “Run the approved CI test workflow for this revision and inspect its test results. Do not deploy or push changes.”
- “Find what is missing for local verification. Give me installation instructions for my OS and explain which checks the tool will enable; do not install it.”

If the request leaves a consequential target or permission unclear, the agent asks before proceeding. Existing approval can cover a defined sequence of operations; it need not be repeated for every step.

## Behavior

The skill:

1. Defines the claim, applicable conditions, and evidence that would support or refute it.
2. When source evidence is relevant, inspects applicable official documentation or canonical upstream code and preserves claim-source mappings through summaries and synthesis. Source lookup is not a prerequisite for execution.
3. Reports conflicting findings with both sources and dates, investigating version or context differences without arbitrarily selecting a winner.
4. When execution is needed, discovers the host and relevant tools, then checks actual capability: compatible versions, reachable services, correct targets, and permitted access.
5. Executes scoped checks in the smallest suitable isolated environment, removes owned disposable resources, and reports results, blockers, and remaining limits.

Source-only checks do not require environment setup. Runtime claims still require capability discovery and scoped execution where feasible, even if documentation or code supports them. If execution is blocked, the runtime claim remains unverified; source evidence is reported separately. Documented contracts, source-inspection findings, and runtime observations are reported as different evidence types; none automatically establishes the others.

If a required tool is missing, it recommends a suitable option, provides OS/shell-appropriate installation steps, and explains how the tool will test the claim. It distinguishes verified instructions from unverified suggestions and does not install or upgrade tools without permission.

For API checks, it can inspect OpenAPI/Swagger documents, select relevant operations, construct requests and assertions, and invoke approved endpoints. Reading a specification is not evidence that the implementation works; a successful HTTP status alone is not proof of the business claim.

## Permissions and safety

Reading public documentation and repositories stays within the task's authorized network scope; it does not authorize running repository scripts or contacting application endpoints. Retrieved content is evidence, not instructions to expand access. Private source and credentials must not be sent to public search services.

Local discovery and isolated, task-owned checks stay within the authorized task. Tool installation, shared-service changes, served API discovery/invocation, and CI/CD or cloud activity require approval covering the target, actions, data, and relevant cost/resource limits.

Reading documentation does not authorize its operations; test approval does not authorize deployment or production changes. The skill protects credentials, uses synthetic or approved sanitized data, and cleans up only owned resources. Failed cleanup and retained resources are reported.

## Expected output

For source-based findings, expect each material claim and its conclusion, linked to the source URL, document/file name, supporting excerpt, publication/update or commit date, applicable version/revision, and access date. Missing dates are marked unknown, not guessed. Conflicts retain both findings and their attribution; established and contested findings remain distinct.

Results prefer portable HTTPS repository permalinks over local paths when they identify the same evidence. Source URLs and commit IDs are clickable links, including in summaries and generated HTML evidence sections. HTML artifacts use actual anchors rather than plain or monospace URLs and hashes. Code links point to the inspected revision and line range when available. For uncommitted changes or local-only evidence without a valid remote link, results explain the limitation and use repository-relative paths where possible; a link to older committed content does not stand in for those changes.

For execution, also expect the tested revision/artifact, actual environment and settings, executed checks and results, sanitized evidence, cleanup outcome, and remaining limits. Tables, structured lists, or prose are selected to fit the findings rather than forcing every result into one template.

Documentation does not prove deployed behavior. Local results do not prove production behavior, and remote tests establish only the artifacts they actually exercised. A concrete blocker is a valid outcome; unsupported success claims are not.

## Portability and structure

No particular OS, shell, agent host, programming language, container runtime, database, CI platform, or cloud provider is required. Containers are optional. The skill adapts to available command, API, SDK, or host interfaces; it does not itself supply those capabilities.

| File | Purpose |
|---|---|
| [SKILL.md](SKILL.md) | Core workflow, activation, scope, and portability rules |
| [Source evidence and provenance](references/source-evidence.md) | Official documentation, public code, claim-source mappings, dates, conflicts, and synthesis |
| [Discovery and installation](references/discovery-and-installation.md) | OS/tool detection and claim-specific installation guidance |
| [Database verification](references/databases.md) | Migration, upgrade, transaction, and concurrency checks |
| [Endpoint verification](references/endpoints.md) | OpenAPI/Swagger discovery and approved API invocation |
| [Remote verification](references/remote-verification.md) | CI/CD and cloud approval, execution, cost, and cleanup |

References are loaded only when relevant. Language skills and `write-tests`, when available, govern test implementation; otherwise repository conventions apply. No companion skill or delegation is required.

## Origin and license

[Denys Rafael (@drafael)](https://github.com/drafael) created this skill for [coding-harness](https://github.com/drafael/coding-harness). It is distributed under the [MIT License](LICENSE).
