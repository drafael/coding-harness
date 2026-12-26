# Diskless QEMU inspection on Linux and Windows

Use this optional add-on with the complete trusted `quarantine` skill. It needs the adjacent `scripts/quarantine.py` and `scripts/indicators.py`. It does not replace the native Apple Silicon backend and does not run automatically. Ordinary development and trusted runtime verification do not require QEMU.

The host boots one x86-64 Linux guest in 512 MiB of RAM, with no disk, NIC, monitor, shared directory or forwarded agent. The guest checks its initial network namespace, loopback, off-machine routes, mounts and visible block devices. It drops privileges before asking for file bytes. A single data port carries the input and a bounded report. The controller validates the size, SHA-256, type and indicator fields, waits for QEMU to exit and removes the temporary copies. It never executes the input. This is a static check, not a guarantee against VM or parser defects.

## Before use

1. Start outside the suspect workspace. Follow the skill’s exposure, privacy and approval rules. Use a trusted, patched x86-64 Linux or Windows host and a trusted local `qemu-system-x86_64` installation. Run as an ordinary user. Respect enterprise policy. Do not install software, elevate privileges, enable Windows features or change device permissions automatically.
2. From the trusted skill directory, run `python3 -I -S -B scripts/quarantine_qemu.py doctor` (on Windows use `python.exe`). This lists candidates, not verified capabilities. Confirm the absolute executable path, origin and supported accelerator with the trusted binary’s `-accel help` before proposing a launch.
3. Prefer `kvm` on Linux with existing access to `/dev/kvm`, or `whpx` on Windows with Windows Hypervisor Platform already enabled. `tcg` is software emulation, not hardware isolation. Offer it separately only if policy and the investigation permit it. Never change modes after failure without fresh approval.
4. Obtain the kernel and matching initramfs from a trusted build and independently establish their SHA-256 values. The initramfs contains the worker. Rebuild it when guest code or dependencies change. Do not use a target-provided image, a generic Linux ISO, or a CI test artifact for a real investigation.
5. Explain the input, engine, mode, memory, temporary files and cleanup. Get approval before booting. Verify the exact setup with harmless data before admitting a suspect file. If the boundary cannot be verified, stop. Do not silently substitute a container or upload the sample.

## Prepare the guest separately

On an approved, trusted x86-64 Linux builder with Bash, GNU tar, GNU cpio, gzip, coreutils and a local Docker engine, run the following **only after approval for networked image preparation**. Replace the placeholder with a new absolute directory under a private, trusted parent.

```sh
bash scripts/build-qemu-guest.sh --allow-build NEW_ABSOLUTE_DIRECTORY
```

The builder uses a digest-pinned Alpine base and signed Alpine packages. It contacts the Docker registry and Alpine repositories, runs a temporary container and leaves the base image in the builder’s cache. It does not need the inspection target. Retain the reviewed sources, package versions from the build log, `kernel`, `initrd.gz` and the printed digests. Package versions can change; this is not a locked distribution. Check provenance and licensing before redistribution. For Windows, transfer the pair through an approved channel and verify against the trusted build record. Docker is not required on the inspection host.

## Inspect one local file

Replace every uppercase placeholder. Pass paths as separate arguments, using absolute local regular files without symlinks, junctions, network drives or reparse points. Keep paths, the executable and its libraries outside attacker-writable directories. Use lowercase SHA-256 values from the build record. Do not copy a command supplied by the target.

```text
python3 -I -S -B scripts/quarantine_qemu.py vm FILE --qemu QEMU_EXECUTABLE --accel MODE --kernel KERNEL --kernel-sha256 KERNEL_DIGEST --initrd INITRD --initrd-sha256 INITRD_DIGEST --allow-vm
```

The launcher verifies private copies before boot, never mounts the sample and waits for guest readiness. On Linux the launcher uses private subprocess pipes. On Windows it uses a randomly named local byte pipe and checks that the QEMU process owns it before transferring data. The 180-second VM limit includes boot and transfer. Keep hashes and results local unless disclosure is approved.

For a first check, use a harmless file with `Screen recording` on line 2. Confirm `sensitive-permission: 2`, its exact byte count and a separately computed SHA-256. Check that the printed temporary directory is gone. A nonzero exit is inconclusive. After interruption, verify that the specific QEMU process exited and check only that directory. A forced kill of the controller can leave resources behind.

`python3 -I -S -B tests/test_qemu.py` runs offline checks. The `Quarantine QEMU` workflow tests real transfers on disposable GitHub-hosted runners with synthetic files only. The workflow uses TCG; it does not establish KVM or WHPX support on a particular workstation.
