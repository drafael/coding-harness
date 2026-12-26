# Quarantine

Assess suspicious software before opening it. If you already ran it or granted remote access, start with [exposure response](references/exposure.md). The skill can recommend avoiding a download without ever retrieving it.

Routine work in a trusted project or environment stays with its normal workflow, including `verify-and-show-evidence` when available. An unfamiliar repository, a failing test or an isolated pattern match is not a reason to stop. If one download is suspect, assess it separately from independent work.

Copy the complete `quarantine/` directory to a trusted skill location. No other skill, package manager, model service or container runtime is required for the conversational workflow. See [SKILL.md](SKILL.md) for the approval rules and [inspection guide](references/inspection.md) for the checks.

For example, “Help me check my camera and screen-recording settings for a Claude certification exam” is routine support, not a quarantine request. “Someone sent me a replacement exam client outside the official portal. Should I trust it?” calls for a trust assessment.

## Example prompts

Describe what you were asked to do and how far you got. Leave out private invitation links, credentials and confidential assignment code.

**Job offers and interview software**

- “The recruiter’s email domain differs from the company’s, and I can’t find the job on its careers page. How can I confirm the role without following their links?”
- “The video interview page says my camera needs a special update. I haven’t downloaded it. How do I check whether it’s from the real vendor?”
- “The coding whiteboard says to paste a command into Terminal to prove I’m human. I haven’t done it. Help me ask for a browser-only interview instead.”
- “The interviewer sent a patched chat app and wants remote control for screen sharing. What would that let them do, and how can I decline without cancelling the interview?”

**Code and software supply chains**

- “A dependency update changed the package name by one letter and switched the download host. From this redacted lockfile diff, what should I verify before installing?”
- “The take-home project has an npm `postinstall` script that fetches another file. Review this redacted snippet without running it or contacting the download site. What would run automatically?”
- “I was asked to run just one failing test, but its shared setup reads my home directory. Help me trace what runs before the test from these excerpts. Don’t run the suite.”
- “Before I install this agent skill, check the public GitHub repository at this commit for unexpected permissions or data sharing. Use only the GitHub API.”

**If you already acted**

- “I ran `npm install` on a recruiter’s project before noticing the hook. This work laptop has access to private repositories. What should I do first, and what should I tell IT?”
- “I granted Accessibility and remote control to an unofficial interview app. The session is still active. Help me contain the exposure now.”

## Optional findings report

If the assessment identifies credible threats, the skill offers a single offline HTML or plain-text report. It includes every finding, mitigation steps and how to verify each fix. Where applicable, it links to verified CVE records, Snyk entries, GitHub Security Advisories or vendor guidance. Scams and suspicious behavior may have no published advisory.

> Create a self-contained HTML report for our security team. Put urgent actions first, separate confirmed findings from open questions, and include verified advisory links. Ask me where to save it. Don’t upload anything.

For a support ticket, ask for plain text instead. Nothing is saved by default.

## Controller

Use a trusted, maintained Python 3 interpreter (syntax requires 3.9+) outside the suspect directory. From this trusted skill directory, run:

```sh
python3 -I -S -B scripts/quarantine.py doctor
```

On Windows, use a known installed interpreter such as `python.exe` instead of `python3`. Do not use a target-provided interpreter, virtual environment, package runner or launcher that might install a runtime. The Python scripts use only the standard library and each other. `doctor` checks names on the search path without running them. It never certifies isolation.

If Python, a required script or a required tool is missing, use the manual workflow. Do not install anything silently. Do not paste target-controlled text into shell commands. Pass validated arguments as separate values through a trusted process interface.

### Public GitHub sample

Only after the user has authorized an anonymous API read of that public repository:

```sh
python3 -I -S -B scripts/quarantine.py github OWNER/REPO --allow-github
```

Replace `OWNER/REPO` with the verified slug. Add `--commit` followed by a full lowercase commit ID to inspect a particular revision. Otherwise the controller resolves the default revision once. GitHub sees the request, repository identifiers and client IP. This is a direct HTTPS request to `api.github.com`, not an isolated checkout. Do not use it if direct network access is prohibited. There is no token, arbitrary host, redirect following, clone or local extraction.

The controller processes bounded API responses and selected text in memory on the caller's system. It prioritizes agent instructions, manifests and startup files, then scripts. It requests at most 20 blobs of up to 512 KiB each. It reports tree position, blob ID, known file category and first matching lines, not raw code or arbitrary paths. Check `truncated`, `skipped`, opaque entries and missing files. An incomplete lookup may return partial results. Do not treat any sample as a review of the entire repository.

### Preferred on Apple Silicon: disposable offline VM

Use `vm` only with explicit approval for the file, guest image, local build, launch and cleanup. First [verify the boundary](references/isolation.md#macos-network-boundary) with a harmless fixture on the exact host and image. Do not use a suspicious file for this check. A test inside Docker cannot verify the VM.

Prerequisites:

- Apple Silicon, macOS 13 or later, hardware virtualization, installed Xcode Command Line Tools and permission to sign a temporary executable locally with the virtualization entitlement.
- A trusted, patched **gzip-compressed raw ARM64 Linux EFI disk** with NoCloud cloud-init, Python 3.9+, systemd, `ip` and named virtio console ports. Use a clean image without personal data. An image for a container, a `.dmg` and a repository-supplied VM are not boot images for this command.
- An independently verified SHA-256 of the compressed image (64 lowercase hex digits). A hash supplied alongside an untrusted download does not establish trust. Allow local space for a copy of the compressed image, the expanded disk, build files and a small boot seed.
- Separate, absolute local paths to the input and image. Use regular files in trusted directories without symlinks, including parent directories. On macOS, `/tmp` is a symlink; use `/private/tmp` for a trusted temporary fixture.

Substitute your approved values for the uppercase placeholders:

```sh
python3 -I -S -B scripts/quarantine.py vm ABSOLUTE_FILE_PATH --image ABSOLUTE_IMAGE_PATH --sha256 IMAGE_SHA256 --allow-vm
```

The controller verifies the compressed bytes, creates a disposable boot disk, compiles and ad-hoc signs `macos.m`, and boots a VM with two CPUs, 2 GiB RAM and a 180-second launcher limit. It does not download anything, start Docker, change the firewall or use your signing identity. The read-only boot seed contains trusted scripts and the input length, not the file contents or name.

After the guest checks pass and the worker drops privileges, the controller sends only the approved bytes through an input-only port. It checks the bounded report from a separate output-only port against the file size and SHA-256. A failed check, timeout or abnormal shutdown is inconclusive. The controller removes its temporary directory on normal exit and handled errors. An abrupt kill can leave files behind. Never retry with a weaker backend automatically.

### Optional QEMU backend on Linux and Windows

On x86-64 hosts, if this trusted skill includes `scripts/quarantine_qemu.py` and `references/qemu.md`, follow that guide. It covers a separate guest build, explicit acceleration choices and file transfer. If the add-on is absent, the manual workflow below remains available.

### Offline worker in an existing isolated environment

On other platforms, prefer a [verified disposable VM](references/isolation.md). The controller does not provision private credentials or automate clones. In a preverified, networkless Linux guest, use the trusted `indicators.py` as an unprivileged user. Run `python3 -I -S -B indicators.py --check` first. The worker checks for visible non-loopback interfaces, selected credential variables and runtime sockets. These checks alone cannot verify the VM. After host-side verification, a trusted supervisor can feed one opaque file through standard input to `python3 -I -S -B indicators.py --stdin`. Do not run the worker directly on the workstation or stream raw output to a terminal.

### Optional container fallback

Only after [checking the lower-assurance boundary](references/isolation.md#lower-assurance-container) and receiving separate approval, use the following argument layout. The uppercase values are placeholders, not instructions to use the active Docker context.

```sh
python3 -I -S -B scripts/quarantine.py file ABSOLUTE_FILE_PATH --image IMAGE_ID --endpoint LOCAL_ENDPOINT --allow-container
```

- Select one known local regular file outside shared or attacker-writable directories. Reject network shares, devices, links and directories. Do not open an app bundle to obtain a file.
- Use the full local `sha256:` image ID of a separately verified Linux image containing trusted Python 3. No image is pulled. Use a verified local Docker Unix socket URI, or the local `npipe:////./pipe/docker_engine` on Windows with Linux containers. No remote daemon, SSH context or personal Docker configuration.
- The CLI streams bytes to the worker, not a host mount. The controller inspects restrictions before starting the container, checks the result schema, and requests removal even after failures. It does not prove the Docker daemon is safe. Check any cleanup warning before proceeding.

The worker computes SHA-256 and identifies some binary headers. It checks small UTF-8 or BOM-marked UTF-16 text for indicators. It does not extract archives, validate signatures, inspect running processes or execute target code. Binary identity alone is inconclusive. Output can contain sensitive identifiers. Keep it local unless the recipient and disclosure are approved.

**Exit status:** zero means the command returned observations, not that the artifact is trustworthy. Nonzero means blocked, interrupted or unavailable. Never retry under weaker controls automatically. Approval flags are reminders, not proof of consent; the human or trusted host must authorize actions outside the model.

## Offline tests

```sh
python3 -I -S -B tests/test_quarantine.py
```

These use synthetic files and simulated provider, VM and container responses. They do not start a VM, run Docker, contact a repository, install software or establish live isolation.

### Linux and Windows CI

The repository’s `Quarantine portability` workflow runs the offline tests on GitHub-hosted Linux and Windows runners. Linux also checks the `file` controller against a local Docker engine. Both hosts boot the same disposable Linux test guest with QEMU, without a network adapter, shared directory or persistent disk. The guest checks its own namespace and runs `indicators.py` on an internal synthetic fixture. The workflow shares the kernel and test initramfs as a one-day Actions artifact, never a user file.

These checks exercise the worker, not a production QEMU launcher or host-to-guest file transfer. Software emulation does not establish hardware isolation. A Windows host running this test does not verify Hyper-V, Windows Sandbox or the Windows Docker named pipe. Do not submit suspect files to CI.

## Origin and license

[Denys Rafael (@drafael)](https://github.com/drafael) created this skill for [coding-harness](https://github.com/drafael/coding-harness). It is distributed under the [MIT License](LICENSE).
