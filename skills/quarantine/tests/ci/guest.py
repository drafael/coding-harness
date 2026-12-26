"""Inside the diskless QEMU test guest only. No input from the host."""

import errno
import os
from pathlib import Path
import socket
import subprocess
import sys

assert os.path.samefile('/proc/1/ns/net', '/proc/self/ns/net')
assert os.listdir('/sys/class/net') == ['lo']
assert all(
    device.name.startswith(('ram', 'loop')) for device in Path('/sys/block').iterdir()
)
assert not any(line.split()[2] in ('9p', 'virtiofs', 'nfs', 'cifs')
               for line in Path('/proc/mounts').read_text().splitlines())
assert not Path('/proc/net/route').read_text().splitlines()[1:]
for family, address in ((socket.AF_INET, '192.0.2.1'), (socket.AF_INET6, '2001:db8::1')):
    # Route selection only: UDP connect sends no packets.
    with socket.socket(family, socket.SOCK_DGRAM) as probe:
        result = probe.connect_ex((address, 53))
        print(f'{family.name}: {errno.errorcode.get(result, result)}', flush=True)
        assert result == errno.ENETUNREACH, (family.name, result)

os.setgroups([])
os.setgid(65534)
os.setuid(65534)
assert os.geteuid() == 65534
result = subprocess.run([sys.executable, '-I', '-S', '-B', '/indicators.py', '--stdin'],
                        input=b'Example only\nScreen recording\n' + b' ' * 65536,
                        capture_output=True, env={}, timeout=30, check=True)
print('QUARANTINE-REPORT ' + result.stdout.decode('ascii').strip(), flush=True)
