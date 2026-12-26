"""Optional, explicitly approved diskless QEMU inspection for Linux and Windows."""

import base64
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile
import threading

sys.path.insert(0, str(Path(__file__).resolve().parent))
try:
    from quarantine import Blocked, Parser, open_regular, regular_file, validate_response
except ImportError:
    sys.exit('Install the complete trusted quarantine skill before using the QEMU add-on.')


def accelerators():
    if platform.machine().lower() not in ('amd64', 'x86_64'):
        return ()
    return {'linux': ('kvm', 'tcg'), 'win32': ('whpx', 'tcg')}.get(sys.platform, ())


def snapshot(source, expected, destination, target):
    if not re.fullmatch('[0-9a-f]{64}', expected):
        raise Blocked('Expected an independently verified SHA-256 for each guest file.')
    metadata = regular_file(source)
    if os.path.samestat(target, metadata):
        raise Blocked('A target cannot be used as a boot file.')
    digest = hashlib.sha256()
    with open_regular(source, metadata) as original, destination.open('xb') as copy:
        while chunk := original.read(1024 * 1024):
            digest.update(chunk)
            copy.write(chunk)
    if digest.hexdigest() != expected:
        raise Blocked('Guest digest mismatch. No VM started.')


def transfer(proc, path, metadata):
    if proc.stdout.readline(7) != b'READY\n':
        raise Blocked('QEMU or guest preflight failed. No file sent.')
    print('Guest checks passed. Streaming one file.', file=sys.stderr)
    digest = hashlib.sha256()
    with open_regular(path, metadata) as source:
        remaining = metadata.st_size
        while remaining:
            if proc.stdout.readline(6) != b'NEXT\n':
                raise Blocked('Invalid guest block request.')
            block = source.read(min(12288, remaining))
            if not block:
                raise Blocked('File shortened during inspection.')
            proc.stdin.write(base64.b64encode(block))
            proc.stdin.flush()
            digest.update(block)
            remaining -= len(block)
        if source.read(1) or os.fstat(source.fileno()).st_mtime_ns != metadata.st_mtime_ns:
            raise Blocked('File changed during inspection.')
    raw = proc.stdout.readline(4097)
    if not raw.endswith(b'\n'):
        raise Blocked('Missing or oversized guest report.')
    report = validate_response(raw, metadata.st_size)
    if report['sha256'] != digest.hexdigest():
        raise Blocked('Guest report did not match the streamed file.')
    if proc.wait(timeout=30) or proc.stdout.read(1):
        raise Blocked('Unexpected guest output or shutdown failure.')
    return report


def inspect_file(args):
    if args.accel not in accelerators():
        raise Blocked('Unsupported host or acceleration mode. No automatic fallback.')
    target = regular_file(args.path)
    executable = Path(args.qemu)
    if (os.path.samestat(target, regular_file(executable)) or not os.access(executable, os.X_OK)
            or (os.name == 'nt' and executable.suffix.lower() != '.exe')):
        raise Blocked('Provide a separate trusted local QEMU executable.')
    with tempfile.TemporaryDirectory(prefix='quarantine-qemu-') as directory:
        folder = Path(directory)
        print('Private VM directory:', folder, file=sys.stderr)
        snapshot(args.kernel, args.kernel_sha256, folder / 'kernel', target)
        snapshot(args.initrd, args.initrd_sha256, folder / 'initrd.gz', target)
        env = {'HOME': directory, 'TMPDIR': directory, 'TEMP': directory, 'TMP': directory}
        if os.name == 'nt':
            env['SystemRoot'] = os.environ['SystemRoot']
        # No shell, terminal, monitor, host path in the guest, disk or network device.
        command = [
            executable, '-no-user-config', '-nodefaults', '-no-reboot', '-display', 'none',
            '-monitor', 'none', '-serial', 'none', '-nic', 'none', '-accel', args.accel,
            '-m', '512M', '-kernel', 'kernel', '-initrd', 'initrd.gz',
            '-chardev', 'stdio,id=worker,signal=off', '-device', 'virtio-serial-pci',
            '-device', 'virtserialport,nr=1,chardev=worker,name=quarantine',
            '-append', f'quiet panic=1 -- {target.st_size}',
        ]
        print(f'Starting diskless QEMU ({args.accel}) without a NIC or shares.', file=sys.stderr)
        with subprocess.Popen(command, cwd=folder, env=env, stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as proc:
            # Terminating QEMU unblocks pipe I/O on both supported hosts.
            timer = threading.Timer(180, proc.kill)
            try:
                timer.start()
                report = transfer(proc, args.path, target)
            finally:
                timer.cancel()
                timer.join()
                if proc.poll() is None:
                    proc.kill()
                    proc.wait()
    print('QEMU exited and temporary files removed.', file=sys.stderr)
    return report


def main():
    parser = Parser(prog='quarantine_qemu.py', allow_abbrev=False)
    commands = parser.add_subparsers(dest='command', required=True)
    commands.add_parser('doctor', help='Discover candidates without executing them.')
    vm = commands.add_parser('vm', allow_abbrev=False, help='Inspect a file in a diskless Linux guest.')
    vm.add_argument('path')
    vm.add_argument('--qemu', required=True, help='Absolute path to trusted qemu-system-x86_64.')
    vm.add_argument('--accel', required=True, choices=('kvm', 'whpx', 'tcg'))
    vm.add_argument('--kernel', required=True)
    vm.add_argument('--kernel-sha256', required=True)
    vm.add_argument('--initrd', required=True)
    vm.add_argument('--initrd-sha256', required=True)
    vm.add_argument('--allow-vm', action='store_true', required=True)
    args = parser.parse_args()
    if args.command == 'doctor':
        report = {'platform': sys.platform, 'qemu_on_path': bool(shutil.which('qemu-system-x86_64')),
                  'candidate_modes': accelerators(), 'isolation': 'unverified'}
    else:
        try:
            report = inspect_file(args)
        except Blocked as error:
            print('Inconclusive:', error, file=sys.stderr)
            return 2
        except (OSError, ValueError, TypeError, KeyError, RecursionError, subprocess.SubprocessError,
                KeyboardInterrupt):
            print('Inconclusive: check failed or interrupted. Verify temporary directory cleanup. '
                  'No automatic fallback.', file=sys.stderr)
            return 2
    print(json.dumps(report, indent=2))
    return 0


if __name__ == '__main__':
    sys.exit(main())
