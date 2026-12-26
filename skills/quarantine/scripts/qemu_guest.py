"""Trusted diskless Linux guest only. No host path or guest shell input."""

import base64
import errno
import json
import os
from pathlib import Path
import socket
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from indicators import check_guest, inspect_stream


def check_isolation():
    if not os.path.samefile('/proc/1/ns/net', '/proc/self/ns/net'):
        raise ValueError
    if os.listdir('/sys/class/net') != ['lo'] or Path('/proc/net/route').read_text().splitlines()[1:]:
        raise ValueError
    if any(not device.name.startswith(('ram', 'loop')) for device in Path('/sys/block').iterdir()):
        raise ValueError
    if any(line.split()[2] in ('9p', 'virtiofs', 'nfs', 'cifs')
           for line in Path('/proc/mounts').read_text().splitlines()):
        raise ValueError
    for family, address in ((socket.AF_INET, '192.0.2.1'), (socket.AF_INET6, '2001:db8::1')):
        # UDP connect checks local route selection without sending a packet.
        with socket.socket(family, socket.SOCK_DGRAM) as probe:
            if probe.connect_ex((address, 53)) != errno.ENETUNREACH:
                raise ValueError


class Input:
    def __init__(self, port):
        self.port = port

    def read(self, count):
        # Request each block separately: a Windows stdio chardev may discard
        # input when guest buffers fill. Base64 also preserves carriage returns.
        count = min(count, 12288)
        self.port.write(b'NEXT\n')
        length = 4 * ((count + 2) // 3)
        encoded = bytearray()
        while len(encoded) < length:
            chunk = self.port.read(length - len(encoded))
            if not chunk:
                raise ValueError
            encoded.extend(chunk)
        block = base64.b64decode(encoded, validate=True)
        if len(block) != count:
            raise ValueError
        return block


def main():
    if os.getppid() != 1 or os.getuid() != 0:
        raise ValueError
    check_isolation()
    size = int(sys.argv[1])
    if size < 0:
        raise ValueError
    # This guest has exactly one virtio-serial data port. Never use the console.
    with open('/dev/vport0p1', 'r+b', buffering=0) as port:
        os.setgroups([])
        os.setgid(65534)
        os.setuid(65534)
        check_guest()
        port.write(b'READY\n')
        report = inspect_stream(Input(port), size)
        port.write(json.dumps(report).encode('ascii') + b'\n')


if __name__ == '__main__':
    main()
