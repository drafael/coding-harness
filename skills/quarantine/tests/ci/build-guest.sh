#!/usr/bin/env bash
# GitHub-hosted Linux only. Build a diskless test guest; never package runner state.
set -euo pipefail
out=$1
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$out/root"
cd "$out/root"

# Acquire the kernel and Python from Alpine's signed repositories at build time.
# No host mounts, credentials, checkout, or target binaries enter the builder.
docker --host unix:///var/run/docker.sock run --rm \
  alpine:3.23@sha256:469c9ea410b9215eaee7976ba6c0639039b444be8e5d638f7abbada189971eb2 \
  sh -ec '
    apk add --no-cache --no-scripts linux-virt python3 >&2
    rm -rf /lib/modules
    tar -C / -cf - boot/vmlinuz-virt bin/busybox lib usr/lib usr/bin/python3*
  ' | tar -xf -
mv boot/vmlinuz-virt ../kernel
mkdir -p dev proc sys tmp run
cp "$here/../../scripts/indicators.py" "$here/guest.py" .
cat > init <<'EOF'
#!/bin/busybox sh
/bin/busybox mount -t devtmpfs devtmpfs /dev || exit 1
exec </dev/null >/dev/console 2>&1
/bin/busybox mount -t proc proc /proc || exit 1
/bin/busybox mount -t sysfs sysfs /sys || exit 1
# A minimal initramfs has no network manager to initialize loopback.
/bin/busybox ip link set lo up || exit 1
/usr/bin/python3 -I -S -B /guest.py
/bin/busybox reboot -f
EOF
chmod 755 init
find . -print0 | cpio --null -o --format=newc --owner=0:0 | gzip -1 > ../initrd.gz
cd ..
sha256sum kernel initrd.gz
