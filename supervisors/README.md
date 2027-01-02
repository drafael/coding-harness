# Next Shift supervisor platforms

Choose the requested worker. The [portable skill](../skills/next-shift/README.md) does not install or start a supervisor. Each directory implements its own recovery, cancellation and verification. Keep the selected directory alongside [platform.ts](platform.ts), [platform.test.ts](platform.test.ts) and, on Linux, [linux.py](linux.py) in a trusted checkout outside the task repository. No other supervisor is needed.

| Worker | macOS and Linux offline checks | Live evidence (macOS only) |
|---|---|---|
| [Pi 1.12.0](next-shift-pi/README.md) | Scripted launcher, SDK, JavaScript and opt-in Maven checks | JavaScript and focused Java/Maven |
| [Codex CLI 0.180.0](next-shift-codex/README.md) | App Server and dynamic tools | JavaScript |
| [OpenCode 2.6.7](next-shift-opencode/README.md) | Managed service and proposal recovery | JavaScript |
| [Copilot CLI 1.0.129](next-shift-copilot/README.md) | ACP and proposal recovery | JavaScript |
| [Claude Code 2.1.358](next-shift-claude/README.md) | Bare print sessions | None |

Offline means real worker processes with scripted responses, **not live inference**. Local checks used macOS 15 on arm64 and Debian 12 arm64 on a Linux 6.8 VM with Landlock ABI 4. Both used Node.js 26.15.1. The [CI workflow](../.github/workflows/next-shift.yml) separates Linux x64 worker checks from platform probes and native Windows refusal. Check the results for your revision. A platform probe alone does not qualify a worker.

## Prepare the host

1. Use an unprivileged account, a trusted Node.js 26 installation and the pinned native worker or Pi package in its README. Follow the worker's instructions for the absolute path. Use a clean environment, not a login profile with credentials. Never set `PI_AUTH` or `CODEX_AUTH` for tests. Do not run untrusted binaries, build plugins or projects.
2. **macOS:** require `/usr/bin/sandbox-exec`. Use fresh private run directories directly under `/private/tmp`.
3. **Linux:** use glibc on x86-64 or arm64, `/usr/bin/python3` with `ctypes`, `libseccomp.so.2`, `/proc`, a kernel with [Landlock ABI 4 or newer](https://docs.kernel.org/userspace-api/landlock.html) enabled and permission to install seccomp filters. On Debian or Ubuntu the packages are `python3` and `libseccomp2`. Use a local POSIX filesystem and private run directories directly under `/tmp`. The supervisor must own the directory. Use an init process that reaps orphans, including for Maven cancellation (`--init` in a container). Unconfirmed process-group shutdown blocks delivery.
4. **Linux gateway workers:** Codex, OpenCode, Copilot and Claude require a dedicated network namespace with only `lo` up and no other interfaces. Landlock restricts TCP ports, not destination addresses. The helper rejects a connected namespace before executing the binary. Pi does not need a gateway. Use an isolated VM with its NIC removed, an approved network namespace, or an offline container. Docker is optional.
5. From `supervisors/` run `node --test platform.test.ts`, then the selected worker's offline suite in its own directory. On a connected Linux host the gateway probe checks **refusal**. Run it again inside the loopback-only environment to check the permitted port and denial of a second port. Do not remove a restriction to get a passing test.

### Linux example without Docker

After installing the approved runtime and worker, an administrator can provide a private network namespace. For example, on a disposable Linux host with `iproute2`, run the following as the ordinary user from `supervisors/`. Choose an unused namespace name. Only namespace setup and switching require administrative permission; the tests run as the original user.

```sh
set -eu
ns=next-shift-$$
sudo ip netns add "$ns"
trap 'sudo ip netns delete "$ns"' EXIT
sudo ip -n "$ns" link set lo up
sudo ip netns exec "$ns" sudo -u "$(id -un)" env -i PATH=/usr/bin:/bin \
  CODEX_BIN="$CODEX_BIN" "$(command -v node)" --test --test-concurrency=1 \
  platform.test.ts next-shift-codex/tests/{live,qualify}.ts
```

Use Bash for the example. Substitute the appropriate variable and test files for other workers. Do not grant network administration privileges to Node or a worker. The CI workflow shows the equivalent disposable container setup with a separate download step.

## Isolation and limits

The Linux helper sets `no_new_privs`, installs seccomp and Landlock restrictions, then replaces itself with the target. The parent tracks the same PID and process group. Workers receive only their own workspace and required runtime files, not the repository, grading controls or caller profile. Keep private inputs and credentials outside system library and shared-data trees, worker installations and permitted caches. Landlock restricts file opens, not all metadata queries. Candidate JavaScript also runs with Node permissions. Maven can spawn approved build tools in its group; use only a reviewed build and cache. Neither sandbox is a general-purpose quarantine.

Linux preflights and synthetic transports deny external networking. The live reader policy permits TCP 443 and TCP DNS, not UDP. The reviewed transport enforces the destination. A loopback-only namespace has **no external provider route** by default. A live gateway deployment would need separately approved and verified connectivity for the reader, such as a fixed TLS pass-through on loopback, without giving the worker egress. No such service ships here. Do not start a live Linux assignment on the strength of these checks. Follow the live instructions only on a host qualified for that route.

## Windows

**Native Windows is unsupported.** Windows ACLs, network isolation and process-tree shutdown need separate enforcement. The Windows job checks refusal, not worker execution. For WSL2, use Linux Node, Python, workers and storage inside the distribution (not Windows executables or `/mnt/c`). Verify the kernel, namespace and process-reaping requirements above and run both sets of checks there. WSL2 is a candidate Linux environment, not a qualified native Windows backend. If a prerequisite is missing, stop or agree on attended work.
