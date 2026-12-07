# Environment Discovery and Installation Guidance

Discover what is available before asking the user to install anything or declaring a claim unverified. Keep initial discovery local, read-only, and relevant to the task unless remote access is already approved. Starting an installed local runtime for required verification is then authorized under the workflow below; it does not require another permission question.

## Establish the execution platform

Use host-provided metadata first, then native read-only queries where available to identify:

- OS family and version, including distribution when installation steps depend on it;
- CPU architecture and any relevant emulation;
- current shell or execution interface and its quoting/path conventions;
- whether commands run on the workstation, inside a sandbox/container, or on another host.

Do not infer the OS from a path alone, assume a Unix shell, or use the workstation's package manager to provision a different execution host. If platform details cannot be observed, ask only for the missing information needed to proceed. Distinguish agent permissions from capabilities the user may have outside the agent's sandbox.

## Discover capabilities, not an inventory of everything

1. Map the claim to required capabilities: a language runtime, database client, service runtime, HTTP client, document parser, or CI integration, for example.
2. Inspect repository wrappers, runtime pins, existing test commands, and setup documentation. These are starting points, not proof that tools are installed or usable.
3. Resolve relevant executables through the actual shell/interface and inspect their supported version/help output. Distinguish real executables from aliases or wrappers. Do not use a package runner that may download or install a missing tool as an availability probe.
4. Check the needed capability, not merely presence. A client may exist while its service is stopped, its version is incompatible, its target is remote, or access is denied. Establish the target before connecting; remote checks still require approval.
5. Prefer a working installed tool, standard-library client, or host-provided integration over a new dependency. An HTTP claim need not require a specific HTTP CLI; a database claim need not require containers if another isolated instance can exercise it.

Summarize material observations as: capability → detected tool/interface and version → execution target → usable/missing/blocked → claim it can test. Include the concrete reason for a blocked capability. Avoid broad filesystem scans, complete environment dumps, credential-store enumeration, or probing unrelated network services.

Reuse these observations within the task. Recheck when the target/configuration changes or a failed command contradicts them; do not treat an old machine snapshot as current evidence.

## Start an installed local runtime and run the check

When the needed runtime is installed but stopped, do not stop at a missing socket or ask whether to start it. For Colima, Podman, Docker, minikube, or an equivalent local backend:

1. Confirm the actual connection/context/profile and backend location. A Docker CLI can target a remote daemon, and a Kubernetes context can target a shared cluster. Local-runtime startup authorization does not cover either remote target.
2. Inspect relevant status and supported startup options. Record the prior state; reuse a suitable running local backend. Otherwise start the installed backend using its documented command/application interface, without a permission prompt. Prefer existing suitable configuration; create a task-owned local machine/profile only when needed. Normal startup image downloads and required test-container pulls are covered, not installation/upgrades of runtime tooling or host repairs.
3. Preserve global default contexts and unrelated workloads. Use explicit per-command targets or task-scoped environment settings. Do not reset, delete, reconfigure or restart an existing runtime as a substitute for diagnosing a startup failure. Privilege escalation or host changes require authorization; never bypass permission controls.
4. Wait for actual engine/cluster readiness with a bounded check. Then provision isolated task-owned dependencies and run the boundary-specific verification and assertions. A started VM, reachable socket or healthy broker is preparation, not a passing integration check. Do not leave the required verification as instructions when it can now run safely.
5. Preserve results and clean up exact owned resources. Existing containers, volumes and profiles remain user-owned even if this task started their runtime. Stop/remove a task-owned runtime/profile only when other workloads will not be disrupted; otherwise leave it running and report that state.

If startup fails, capture the concrete error and identify the missing permission, incompatible configuration or unavailable artifact. Reassess after repeated failures rather than retrying unchanged startup commands. Ask for the specific action needed only when it falls outside this local-startup scope.

## Explain and provide installation instructions

When no existing capability suffices, provide a small, actionable recommendation rather than only saying “install a runtime”:

- **Claim and gap:** what remains uncertain, what capability is missing, and why inspection or available substitutes do not establish it.
- **Recommended tool:** why this tool and compatible version fit the detected OS/architecture and repository. Offer a simpler existing alternative when one actually works.
- **Installation steps:** ready-to-run commands for the detected shell and existing package manager, or official installer steps when appropriate. Consult official documentation for the relevant platform/version. Do not invent package names, URLs, flags, or assume a package manager is installed. If instructions cannot be checked, label them unverified rather than presenting them as tested.
- **Effects and prerequisites:** downloads, permissions/elevation, service startup, configuration changes, disk/cost implications, or a restart when material. Prefer the least invasive supported installation; do not change global defaults unnecessarily.
- **Post-install check:** the version/capability/readiness checks that will establish whether the tool is usable. Identify which environment must run them.
- **Verification use:** the planned operations, fixtures, assertions, and expected evidence. Explain what the tool will not prove and how disposable resources will be removed.

Use explicit placeholders for user-supplied values, never credentials. Do not suggest disabling security controls or executing an unreviewed downloaded script merely to bypass an installation failure.

Providing instructions does not install the tool. Let the user perform the steps, or obtain explicit permission before executing them. Existing approval can cover specified installations but not unrelated upgrades or host repairs. After installation, recheck actual availability and run the planned verification within its approved scope; do not assume installation itself verifies the claim.
