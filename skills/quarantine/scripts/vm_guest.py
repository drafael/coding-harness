"""Trusted NoCloud startup script for the temporary Linux VM. Never run on the host."""

import errno
import json
import os
from pathlib import Path
import select
import socket
import subprocess
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
from indicators import check_guest, inspect_stream


def stop_image_services():
    # Some Colima images start Docker by default, even without a NIC. Do not
    # admit input while its bridge, socket activation or local API is available.
    units = ['docker.socket', 'docker.service', 'containerd.service']

    def systemctl(*args):
        return subprocess.check_output(['/usr/bin/systemctl', *args], timeout=25, text=True).strip()

    installed = [u for u in units if systemctl('show', '-p', 'LoadState', '--value', u) != 'not-found']
    if not installed:
        return
    systemctl('stop', *installed)
    systemctl('mask', '--runtime', *installed)
    for unit in installed:
        if (systemctl('show', '-p', 'LoadState', '--value', unit) != 'masked'
                or systemctl('show', '-p', 'ActiveState', '--value', unit) != 'inactive'):
            raise ValueError
    if Path('/sys/class/net/docker0').exists():
        subprocess.run(['/usr/sbin/ip', 'link', 'delete', 'docker0'], timeout=5, check=True)

    # systemd can leave a stale node after docker.socket stops. Never unlink
    # a bound socket or hide an uncertain result from the unprivileged check.
    for node in (Path('/run/docker.sock'), Path('/run/containerd/containerd.sock')):
        if not node.exists():
            continue
        if node.is_symlink() or not node.is_socket() or str(node) in Path('/proc/net/unix').read_text():
            raise ValueError
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
            if client.connect_ex(str(node)) != errno.ECONNREFUSED:
                raise ValueError
        node.unlink()


def check_vm():
    if not os.path.samefile('/proc/1/ns/net', '/proc/self/ns/net'):
        raise ValueError
    if any(line.split()[2] in ('virtiofs', '9p', 'fuse.sshfs', 'nfs', 'cifs')
           for line in Path('/proc/mounts').read_text().splitlines()):
        raise ValueError
    if set(os.listdir('/sys/class/net')) - {'lo', 'docker0'}:
        raise ValueError
    stop_image_services()
    if os.listdir('/sys/class/net') != ['lo'] or Path('/run/containerd/containerd.sock').exists():
        raise ValueError
    # UDP connect selects a route without sending data, even on a failed preflight.
    for family, address in ((socket.AF_INET, '192.0.2.1'), (socket.AF_INET6, '2001:db8::1')):
        with socket.socket(family, socket.SOCK_DGRAM) as probe:
            if probe.connect_ex((address, 53)) != errno.ENETUNREACH:
                raise ValueError


class VirtioInput:
    """Read a length-delimited virtio stream, not a conventional EOF stream."""

    def __init__(self, port):
        self.port = port
        self.poller = select.poll()
        self.poller.register(port, select.POLLIN)

    def read(self, count):
        chunk = self.port.read(count)
        if chunk:
            return chunk
        # Apple VZ can deliver an empty buffer between 64 KiB blocks. Wait
        # for actual data, never retry a hangup/error or accept a short file.
        # The launcher bounds the lifetime of the entire guest, including poll.
        events = self.poller.poll()
        if not events or events[0][1] != select.POLLIN:
            raise ValueError
        return self.port.read(count)


def main(size):
    if sys.platform != 'linux' or os.getuid() != 0 or size < 0:
        raise ValueError
    if Path('/sys/class/block/vdb/ro').read_text().strip() != '1':
        raise ValueError
    ports = Path('/dev/virtio-ports')
    incoming, outgoing = ports / 'quarantine.input', ports / 'quarantine.output'
    for _ in range(100):
        if incoming.is_char_device() and outgoing.is_char_device():
            break
        time.sleep(0.1)
    else:
        raise ValueError
    with incoming.open('rb', buffering=0) as source, outgoing.open('wb', buffering=0) as output:
        check_vm()
        os.setgroups([])
        os.setgid(65534)
        os.setuid(65534)
        check_guest()
        output.write(b'READY\n')
        report = inspect_stream(VirtioInput(source), size)
        output.write(json.dumps(report).encode('ascii') + b'\n')


if __name__ == '__main__':
    main(int(sys.argv[1]))
