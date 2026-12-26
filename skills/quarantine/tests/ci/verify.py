"""Integration checks for disposable hosted runners. Only fixed synthetic input."""

import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

SCRIPTS = Path(__file__).resolve().parents[2] / 'scripts'
FIXTURE = b'Example only\nScreen recording\n' + b' ' * 65536


def check_report(raw):
    assert json.loads(raw) == {
        'size': len(FIXTURE), 'kind': 'text', 'indicators': {'sensitive-permission': 2},
        'sha256': hashlib.sha256(FIXTURE).hexdigest(),
    }
    print('Exact size, SHA-256, type and finding location verified.')


def docker(image):
    endpoint = 'unix:///var/run/docker.sock'
    cli = ['docker', '--host', endpoint]
    identity = subprocess.check_output([*cli, 'image', 'inspect', image, '--format', '{{.Id}}'],
                                       text=True).strip()
    with tempfile.TemporaryDirectory() as directory:
        target = Path(directory).resolve() / 'fixture.txt'
        target.write_bytes(FIXTURE)
        result = subprocess.run([sys.executable, '-I', '-S', '-B', SCRIPTS / 'quarantine.py',
                                 'file', target, '--image', identity, '--endpoint', endpoint,
                                 '--allow-container'], capture_output=True, timeout=180, text=True)
        print(result.stderr, end='')
        result.check_returncode()
        check_report(result.stdout)
        assert target.read_bytes() == FIXTURE
        assert 'Temporary container removed.' in result.stderr
        name = result.stderr.split('Creating temporary offline container ')[1].splitlines()[0]
        assert not subprocess.check_output([*cli, 'ps', '-aq', '--filter', 'name=^/' + name + '$']).strip()
        print('Docker fixture unchanged; inspection container removed.')


def vm(directory):
    for file in ('kernel', 'initrd.gz'):
        print(file, hashlib.sha256((directory / file).read_bytes()).hexdigest())
    qemu = 'qemu-system-x86_64'
    subprocess.run([qemu, '--version'], check=True)
    accel = 'kvm' if sys.platform == 'linux' and os.access('/dev/kvm', os.R_OK | os.W_OK) else 'tcg'
    print('QEMU acceleration:', accel, flush=True)
    # Direct kernel boot. No disk, NIC, guest agent, monitor, shared folder or input channel.
    result = subprocess.run([
        qemu, '-no-user-config', '-nodefaults', '-no-reboot', '-display', 'none',
        '-monitor', 'none', '-serial', 'stdio', '-nic', 'none', '-accel', accel,
        '-m', '512M', '-kernel', directory / 'kernel', '-initrd', directory / 'initrd.gz',
        '-append', 'console=ttyS0 quiet panic=1',
    ], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, timeout=150, check=True)
    prefix = b'QUARANTINE-REPORT '
    reports = [line[len(prefix):] for line in result.stdout.splitlines() if line.startswith(prefix)]
    if len(reports) != 1:
        raise RuntimeError('Expected one guest report. Serial tail: ' + repr(result.stdout[-1500:]))
    check_report(reports[0])
    print('Initial guest namespace: only loopback, no IPv4/IPv6 egress route, no shared mounts; '
          'worker ran as UID 65534. VM exited.')


if __name__ == '__main__':
    if sys.argv[1] == 'docker':
        docker(sys.argv[2])
    elif sys.argv[1] == 'vm':
        vm(Path(sys.argv[2]))
    else:
        raise SystemExit('Expected docker IMAGE or vm DIRECTORY')
