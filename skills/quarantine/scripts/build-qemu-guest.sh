#!/usr/bin/env bash
# Run on a trusted x86-64 Linux builder, never from an inspection target.
set -euo pipefail
umask 077
if [[ $# != 2 || $1 != --allow-build || $2 != /* || $(uname -sm) != 'Linux x86_64' ]]; then
  echo 'Usage: build-qemu-guest.sh --allow-build NEW_ABSOLUTE_DIRECTORY' >&2
  exit 2
fi
here=$(cd "$(dirname "$0")" && pwd)
mkdir -m 700 -- "$2"
cd -- "$2"
# Keep the output directory private but guest libraries readable by UID 65534.
umask 022
mkdir root
trap 'rm -rf -- root' EXIT

# The builder gets no host mounts or credentials. Only the signed Alpine
# package repositories are needed, never the file to be inspected.
docker --host unix:///var/run/docker.sock run --rm \
  alpine:3.23@sha256:469c9ea410b9215eaee7976ba6c0639039b444be8e5d638f7abbada189971eb2 \
  sh -ec '
    apk add --no-cache --no-scripts linux-virt python3 >&2
    apk info -v >&2
    rm -rf /lib/modules
    tar -C / -cf - boot/vmlinuz-virt bin/busybox lib usr/lib usr/bin/python3*
  ' | tar -C root -xf -
mv root/boot/vmlinuz-virt kernel
mkdir -p root/{dev,proc,sys,tmp,run}
install -m 644 "$here/indicators.py" "$here/qemu_guest.py" root/
cat > root/init <<'EOF'
#!/bin/busybox sh
/bin/busybox mount -t devtmpfs devtmpfs /dev || exit 1
exec </dev/null >/dev/null 2>&1
/bin/busybox mount -t proc proc /proc || exit 1
/bin/busybox mount -t sysfs sysfs /sys || exit 1
/bin/busybox ip link set lo up || exit 1
/usr/bin/python3 -I -S -B /qemu_guest.py "$1"
/bin/busybox reboot -f
EOF
chmod 755 root/init
(
  cd root
  # Normalize filesystem metadata for repeat builds from the same packages.
  chmod 755 . dev proc sys tmp run
  find . -exec touch -h -d @0 {} +
  find . -print0 | LC_ALL=C sort -z | cpio --quiet --reproducible --null -o --format=newc --owner=0:0
) | gzip -n -1 > initrd.gz
sha256sum kernel initrd.gz
