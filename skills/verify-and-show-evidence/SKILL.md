---
name: verify-and-show-evidence
description: Verify material migration, transaction, concurrency, API, service-integration, or runtime claims during planning, implementation, or review through scoped execution. Discover the OS, CLI tools, and execution environments; prefer isolated local checks and support explicitly user-approved endpoints, CI/CD, and cloud tests. Recommend missing tools with OS-appropriate installation guidance; own isolation, cleanup, and evidence limits. Additionally verify claims against official documentation and public source repositories, preserving claim-source URLs, names, excerpts, dates, versions/commits, and conflicts through synthesis. Source evidence supplements—not replaces—required runtime checks. Not a general workstation-setup or deployment skill.
license: See LICENSE
---

# Verify and Show Evidence

Before settling for “unverified” on a runtime claim, discover available execution capabilities and seek a safe, isolated local check. Official documentation and public source code provide additional evidence; they do not replace checking the actual runtime boundary. Documentation can establish a stated contract, source inspection can explain an implementation, and execution can demonstrate behavior under tested conditions. Do not present one as another.

## Activation and ownership

For trusted repositories and environments, follow the normal workflow below, including §4 local startup and approved remote checks. The presence of `quarantine` does not require another preflight or approval. A new checkout, a security test, a failed build or a request to verify a migration is not by itself a trust concern.

If the user questions a specific artifact's trustworthiness or concrete evidence suggests it may harm the host, pause only checks that would acquire, load or run it. Use a trusted `quarantine` skill for that item if available; otherwise assess supplied evidence without executing it. Continue independent verification in a trusted environment. Do not use ordinary verification permissions to run the suspect item.

Use during planning as well as implementation and review when a consequential claim needs runtime evidence that code inspection or existing tests do not provide. Examples include applying a database migration, reproducing a transaction race, or checking an integration against a real service. Discover and use suitable isolated local execution capabilities before declaring verification blocked; use approved remote checks when local verification is inadequate.

Also activate when a consequential technical claim needs support from official documentation or public source repositories, such as a version-specific API guarantee or upstream implementation detail. This is an additional evidence path, not a replacement for the execution workflow. Finding a supporting passage or code excerpt does not discharge a required runtime check; unavailable external sources do not block otherwise feasible local verification.

Do not provision infrastructure for ordinary unit tests or concerns outside the requested task. A verification experiment can inform a plan without authorizing production-code changes. This skill does not authorize delegation.

Language skills and `write-tests`, when available, govern code and test design. Otherwise follow repository test conventions; no companion skill is required. This skill owns source selection, claim-source mappings, conflict reporting, environment discovery, execution feasibility, isolation, resource lifecycle, and the limits of the resulting evidence.

## Portability

No operating system, shell, agent host, programming language, container runtime, database engine, CI system, or cloud provider is required. Use capabilities exposed by the current host: command execution, APIs, SDKs, or other supported interfaces. Derive concrete operations from repository configuration and the installed tool's or service's documented behavior; do not assume command names, paths, versions, or authentication mechanisms.

Use available browsing, search, repository, or file interfaces to inspect sources. If a source cannot be retrieved, report that limit rather than inventing a quotation or citation.

For execution, isolation is a requirement, not a particular technology. Containers are one option, not a prerequisite. If the current host cannot discover or execute a suitable environment, identify that limitation and request the missing capability or provide a clearly unexecuted verification procedure. Never imply an operation ran when the interface was unavailable.

## Load references when relevant

- [Source evidence and provenance](references/source-evidence.md): official documentation, public repositories, claim-source mappings, dates, conflicts, and synthesis.
- [Discovery and installation guidance](references/discovery-and-installation.md): automatic OS/tool discovery, capability checks, and claim-specific installation instructions.
- [Endpoint verification](references/endpoints.md): user-approved API discovery and invocation using OpenAPI/Swagger.
- [Database verification](references/databases.md): migrations, transactions, locks, concurrency, and upgrade behavior.
- [CI/CD and cloud verification](references/remote-verification.md): approval scope, remote execution, cost, data handling, and cleanup.

## Workflow

### 1. Define the claim

State the assertion and what evidence would support or refute it. Identify the real dependency and important conditions: version, configuration, isolation level, schema, permissions, or transaction boundaries. Keep verification tied to a demonstrated risk or explicit requirement.

Separate questions about documented guarantees or implementation from claims that require execution. A disposable environment cannot establish every property of a deployed system, representative data, or load.

### 2. Gather source evidence when relevant

Source lookup is an additional evidence path, not a prerequisite for local execution. For runtime claims, proceed with capability discovery and execution even when external sources are unnecessary or unavailable. Follow the source-evidence reference for claims supported by external sources. Prefer applicable official documentation and canonical upstream repositories; inspect the actual passage or code rather than relying on search snippets. Match documentation versions and repository revisions to the claim.

For source-based findings, map every material factual claim to its source URL, document or file name, supporting excerpt, and publication/update date. For code, include a commit-pinned file/line permalink and commit date. Record the applicable release/version and access date; mark missing dates unknown rather than substituting the access date. Keep these mappings attached through notes, summaries, and synthesis, including any authorized handoff.

Preserve conflicting findings with both values or behaviors, sources, and dates. Investigate version, configuration, measurement period, and methodology differences; do not silently select a winner or average incompatible values. Explain a resolution only when evidence establishes it; otherwise report the conflict as unresolved.

If the claim is solely about a documented contract or inspected implementation, report the source evidence without provisioning an environment. For claims about runtime behavior, continue with execution; a supporting citation is not a reason to skip capability discovery or the required check. If execution is blocked, report source support separately from the unverified runtime claim.

### 3. Discover execution capabilities before declaring a blocker

Automatically establish the execution host's OS, version, architecture, and shell/interface from host metadata or safe read-only probes. Do not assume the agent host, a remote runner, and the target service use the same platform. Inspect relevant repository instructions, runtime pins, test harnesses, build wrappers, migration configuration, and CI definitions, then discover CLI tools and services relevant to the claim. Follow the discovery reference; reuse existing capabilities before recommending installation.

Discover capabilities relevant to the claim: isolated processes, temporary service instances, containers, virtual machines, or existing test environments. Establish target location and ownership before connecting, then check reachability and required artifacts within the authorized scope. An installed client alone is not execution capability, and a local-looking target name does not establish that execution is local or private. A stopped installed local runtime is a startup step, not a verification blocker: start it under §4, wait for readiness, and continue with the actual check.

Select the target explicitly for each operation rather than changing global defaults. Inspect only configuration needed for the task; do not dump credentials, complete environments, or unrelated infrastructure inventories. Reuse repository harnesses when they exercise the required boundary.

### 4. Choose the execution scope

Within the authorized task, use available local capabilities and create isolated, task-owned environments without asking redundant setup questions. Prefer the smallest environment that exercises the actual boundary—not necessarily the most production-like environment. Prefer disposable resources over changing a developer's existing database or service.

When verification needs containers or a local cluster, start an installed local runtime/backend without asking for permission. This includes Colima, Podman machines/services, Docker Engine/Desktop, minikube, and equivalent installed tools. Confirm the target is on the execution host, preserve existing configuration/workloads, and use explicit context/profile/connection selection rather than changing global defaults. Ordinary local startup, a task-owned local VM/profile when needed, and required container/base-image downloads are within this authorization. Announce the action briefly, wait for bounded readiness, then create isolated test resources and execute the required verification; runtime startup alone is not evidence that the claim passed.

Ask before installing or upgrading tools, privilege escalation or host repairs, disruptive restarts/reconfiguration of existing runtimes or shared workloads, and remote/network/cost actions beyond the local verification scope above. Do not bypass host permission controls. When a required capability is genuinely missing or startup is blocked, recommend the smallest suitable action with OS/shell-appropriate instructions and explain which claim it will enable. Instructions are not permission to execute an installation.

Task-owned isolated local service/API checks are covered by this execution scope; do not ask again merely to invoke their verification endpoints. Existing/shared services and remote endpoints still require target/operation approval under the endpoint reference. If local verification is inadequate, propose a specific CI/CD or cloud check and obtain explicit approval under the remote reference. Possession of credentials alone is not permission.

If the boundary cannot be exercised safely or proportionately, report the concrete capability checked, blocker encountered, and remaining uncertainty. Do not invent a passing substitute or repeatedly retry an unchanged failure.

### 5. Prepare and execute an isolated check

- Use uniquely identified resources and record ownership before creating them. Arrange cleanup for success, failure, timeout, and cancellation.
- Use synthetic or approved sanitized data. Do not copy production data by default.
- Limit privileges, filesystem access, and network exposure to what the experiment requires. Keep task-owned data separate from shared data and avoid exposing test services beyond the required clients.
- Execute actual changed artifacts where practical. If using a prototype or reduced fixture, state what differs and rerun the relevant check against the final implementation before claiming it is verified.
- Bound readiness waits and execution according to the experiment. Check execution status and assertions; a ready environment or completed job is not proof of correctness.
- Preserve diagnostic evidence before teardown. Never broaden cleanup to unrelated resources, perform bulk cleanup of shared environments, or stop an existing service to tidy up an experiment.
- Record the runtime's prior state and the resources created for this task. Remove owned test resources; stop/remove a task-owned runtime/profile only when that will not disrupt other workloads. Starting a previously stopped runtime does not make its existing containers, volumes or profiles task-owned. If it must remain running to preserve other workloads, report that explicitly.

### 6. Report evidence, conflicts, and limits

If execution created disposable resources, confirm that owned resources were removed. If cleanup fails, identify the exact remaining resources and required action; do not claim success or delete resources of uncertain ownership.

Report concisely:

- the claim, conclusion, and basis: documented contract, source inspection, runtime observation, or a combination;
- for source-based findings, claim-source mappings with excerpts, dates, applicable versions/revisions, and inline citations or linked references;
- conflicting findings and their attribution, separated from established findings;
- for execution, the tested revision or working-tree state, actual runtime/configuration, operations, assertions/results, sanitized evidence location when retained, and cleanup outcome;
- untested boundaries, unavailable sources, and concrete blockers.

Use portable, clickable links in reports and generated deliverables, including HTML evidence sections:

- Prefer HTTPS repository file/line permalinks over absolute local paths or `file://` links when they identify the same inspected evidence. Pin code links to the inspected commit when possible.
- Render source URLs as clickable Markdown links or native clickable citations, not URLs inside backticks or code blocks. In generated HTML, use actual anchor elements with `href` attributes; plain URL text, even when styled as a link or shown in monospace, is not sufficient.
- Render commit IDs as clickable links to the repository's commit page when a valid URL is available. A short hash may be the link label; use the full hash in the target URL. In HTML, put the hash inside an anchor; a `code` element alone is not clickable.
- Derive links from confirmed repository metadata and the hosting provider's web URL format. Do not invent URLs, expose credentials, or publish private evidence merely to create a link.
- A required evidence attachment in a standalone HTML report must be embedded or have an already-authorized HTTPS artifact URL, not depend on a local sidecar. Test the embedded download from an HTML-only copy with networking and page JavaScript disabled; compare the payload bytes/hash. See the source-evidence reference for the single-file procedure and hash-cycle caveat.
- For uncommitted changes, unpublished commits, or local-only artifacts without a valid repository link, use repository-relative paths where possible and explain the limitation. Do not present a committed-file link as evidence of uncommitted changes; label a linked base commit as the base, not the tested working tree.

Apply these rules to summaries, handoffs, evidence tables, and source/revision sections in generated artifacts as well as the detailed findings. Before delivery, inspect the emitted link markup and confirm its targets identify the intended source or commit; visual styling alone does not establish clickability. Follow [Source evidence and provenance](references/source-evidence.md#portable-clickable-links) for source-link selection.

Match the format to the content: tables for comparable values, structured lists for technical findings, and prose for explanations. Preserve source qualifications and distinguish direct evidence from inference. A source-backed contract is not an observed runtime result.

Keep reusable checks in the project's established test infrastructure when appropriate and within scope. Do not automatically commit exploratory harnesses or put machine-specific experiment details into an ADR. Preserve an honest “unverified” result when evidence remains insufficient—after checking feasible source and execution paths, not instead of checking them.
