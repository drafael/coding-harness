"""Run the actual optional controller with a locally built guest and synthetic files only."""

import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


if __name__ == '__main__':
    directory = Path(sys.argv[1]).resolve()
    qemu = Path(shutil.which('qemu-system-x86_64')).resolve(strict=True)
    subprocess.run([qemu, '--version'], check=True)
    controller = Path(__file__).resolve().parents[1] / 'scripts' / 'quarantine_qemu.py'
    kernel = directory / 'kernel'
    initrd = directory / 'initrd.gz'
    kernel_hash = hashlib.sha256(kernel.read_bytes()).hexdigest()
    initrd_hash = hashlib.sha256(initrd.read_bytes()).hexdigest()
    print('kernel:', kernel_hash, 'initrd:', initrd_hash, flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp).resolve() / 'example file.bin'
        command = [sys.executable, '-I', '-S', '-B', controller, 'vm', target,
                   '--qemu', qemu, '--accel', 'tcg', '--allow-vm', '--kernel', kernel,
                   '--kernel-sha256', kernel_hash, '--initrd', initrd, '--initrd-sha256']
        target.write_bytes(b'fixture')
        rejected = subprocess.run([*command, '0'*64], capture_output=True, text=True, timeout=30)
        assert rejected.returncode == 2 and not rejected.stdout and 'digest mismatch' in rejected.stderr
        print('Rejected a wrong pin before VM startup.')
        for data, kind, hits in [
            (b'Example only\r\nScreen recording\r\n' + b' ' * 65536, 'text', {'sensitive-permission': 2}),
            (b'PK\x03\x04' + bytes(range(256)) * 4097 + b'\0\xff', 'zip', {}),
            (b'', 'text', {}),
        ]:
            target.write_bytes(data)
            result = subprocess.run([*command, initrd_hash], capture_output=True, text=True, timeout=220)
            print(result.stderr, end='', flush=True)
            result.check_returncode()
            assert json.loads(result.stdout) == dict(size=len(data), kind=kind, indicators=hits,
                                                     sha256=hashlib.sha256(data).hexdigest())
            assert target.read_bytes() == data
            workspace = result.stderr.split('Private VM directory: ', 1)[1].splitlines()[0]
            assert not Path(workspace).exists()
            print(kind, len(data), 'bytes: matched host digest, indicators, input and cleanup.', flush=True)
