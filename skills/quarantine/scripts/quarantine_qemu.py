"""Optional, explicitly approved diskless QEMU inspection for Linux and Windows."""

import hashlib
import io
import json
import os
from pathlib import Path
import platform
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
try:
    from quarantine import Blocked, Parser, open_regular, regular_file, transfer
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


def connect_windows_pipe(proc, name):
    # Unlike QEMU's Windows stdio handler, a byte-mode pipe preserves CR and
    # applies backpressure instead of discarding input when buffers are full.
    import ctypes
    from ctypes import wintypes
    import msvcrt

    server_pid = ctypes.WinDLL('kernel32').GetNamedPipeServerProcessId
    server_pid.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.ULONG)]
    server_pid.restype = wintypes.BOOL
    while proc.poll() is None:
        try:
            port = open('\\\\.\\pipe\\' + name, 'r+b', buffering=0)
        except FileNotFoundError:
            time.sleep(0.05)
            continue
        owner = wintypes.ULONG()
        if (not server_pid(msvcrt.get_osfhandle(port.fileno()), ctypes.byref(owner))
                or owner.value != proc.pid):
            port.close()
            raise Blocked('Cannot confirm the local pipe owner.')
        # Popen closes these streams on exit. The input and output share a
        # duplex pipe, not a seekable file, so do not use BufferedRandom.
        proc.stdin = io.BufferedWriter(port)
        proc.stdout = io.BufferedReader(port)
        return
    raise Blocked('QEMU stopped before opening its local pipe.')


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
            name = 'quarantine-' + secrets.token_hex(16)
            channel = 'pipe,id=worker,path=' + name
            stdio = subprocess.DEVNULL
        else:
            channel = 'stdio,id=worker,signal=off'
            stdio = subprocess.PIPE
        # No shell, terminal, monitor, host path in the guest, disk or network device.
        command = [
            executable, '-no-user-config', '-nodefaults', '-no-reboot', '-display', 'none',
            '-monitor', 'none', '-serial', 'none', '-nic', 'none', '-accel', args.accel,
            '-m', '512M', '-kernel', 'kernel', '-initrd', 'initrd.gz',
            '-chardev', channel, '-device', 'virtio-serial-pci',
            '-device', 'virtserialport,nr=1,chardev=worker,name=quarantine',
            '-append', f'quiet panic=1 -- {target.st_size}',
        ]
        print(f'Starting diskless QEMU ({args.accel}) without a NIC or shares.', file=sys.stderr)
        with subprocess.Popen(command, cwd=folder, env=env, stdin=stdio,
                              stdout=stdio, stderr=subprocess.DEVNULL) as proc:
            # Terminating QEMU unblocks pipe I/O on both supported hosts.
            timer = threading.Timer(180, proc.kill)
            try:
                timer.start()
                if os.name == 'nt':
                    connect_windows_pipe(proc, name)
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
