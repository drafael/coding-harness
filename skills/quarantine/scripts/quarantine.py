"""Read-only discovery, public GitHub triage and explicitly approved offline workers."""

import argparse
import base64
import collections
from contextlib import contextmanager
import gzip
import hashlib
import http.client
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import secrets
import shutil
import stat
import subprocess
import sys
import tempfile
import zlib

# Run with -I -S. Only the trusted companion file beside this controller is imported.
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from indicators import KINDS, RULES, TEXT_LIMIT, inspect_bytes


class Parser(argparse.ArgumentParser):
    def error(self, message):
        # argparse normally echoes unknown arguments, which may include a token.
        self.print_usage(sys.stderr)
        self.exit(2, 'Invalid arguments or missing approval flag. Use --help.\n')


class Blocked(Exception):
    """Only fixed explanations, never raw provider, file or process output."""


def discover():
    tools = {
        'darwin': ['limactl', 'vfkit', 'colima', 'tart'],
        'linux': ['virsh', 'qemu-system-x86_64', 'qemu-system-aarch64'],
        'win32': ['WindowsSandbox.exe', 'vmconnect.exe'],
    }.get(sys.platform, [])
    candidates = [name for name in tools + ['podman', 'docker'] if shutil.which(name)]
    if sys.platform == 'darwin' and platform.machine() == 'arm64' and all(
            os.access('/usr/bin/' + name, os.X_OK) for name in ('clang', 'codesign', 'hdiutil')):
        candidates.insert(0, 'Apple Virtualization (vm; requires a verified local image)')
    return {
        'platform': sys.platform,
        'candidates': candidates,
        'isolation': 'unverified',
        'next': 'Verify a disposable VM before use. Tool discovery does not authorize a launch.',
    }


# Anonymous API budget: one commit, one tree and at most 20 small blobs. No
# checkout, redirects, URL handlers, proxy inheritance, .netrc or credential helpers.
MAX_BLOBS = 20
PRIORITY = (
    'skill.md', 'agents.md', 'claude.md', 'mcp.json', '.mcp.json', 'hooks.json',
    'tasks.json', 'settings.json', 'devcontainer.json', 'package.json', 'setup.py',
    'pyproject.toml', 'dockerfile', 'makefile', 'pom.xml', 'build.gradle',
    'build.gradle.kts', 'manifest.json', '.gitmodules', 'readme.md',
)
SCRIPT = re.compile(r'\.(?:sh|bash|zsh|py|ps1|bat|cmd|vbs|js|cjs|mjs|ts|applescript)$')


def github_json(path, limit):
    connection = http.client.HTTPSConnection('api.github.com', timeout=12)
    try:
        connection.request('GET', path, headers={
            'User-Agent': 'quarantine-static-review', 'Accept': 'application/vnd.github+json',
        })
        response = connection.getresponse()
        if response.status != 200:
            raise Blocked('GitHub refused the request or redirected it. No credentials or retry used.')
        payload = response.read(limit + 1)
        if len(payload) > limit:
            raise Blocked('GitHub response exceeded the inspection budget.')
        value = json.loads(payload)
        if not isinstance(value, dict):
            raise Blocked('Unexpected GitHub response.')
        return value
    finally:
        connection.close()


def object_id(value):
    if not isinstance(value, str) or not re.fullmatch('[0-9a-f]{40}', value):
        raise Blocked('Invalid GitHub object identity.')
    return value


def github(repo, revision):
    if not re.fullmatch(r'[A-Za-z0-9-]+/[A-Za-z0-9_.-]+', repo) or repo.split('/')[1] in ('.', '..'):
        raise Blocked('Expected a public GitHub OWNER/REPO, not a URL, path or credential.')
    ref = object_id(revision) if revision is not None else 'HEAD'
    print('Anonymous GitHub API lookup; no clone or installation.', file=sys.stderr)
    root = '/repos/' + repo
    commit = github_json(root + '/commits/' + ref, 4 * 1024 * 1024)
    sha = object_id(commit['sha'])
    if revision is not None and sha != revision:
        raise Blocked('GitHub returned a different revision.')
    tree_id = object_id(commit['commit']['tree']['sha'])
    tree = github_json(root + '/git/trees/' + tree_id + '?recursive=1', 8 * 1024 * 1024)
    if tree.get('sha') != tree_id or not isinstance(tree['tree'], list):
        raise Blocked('Unexpected GitHub tree.')

    skipped = collections.Counter()
    candidates = []
    for index, entry in enumerate(tree['tree'], 1):
        if entry['type'] == 'tree':
            continue
        if entry['type'] != 'blob' or entry['mode'] not in ('100644', '100755'):
            skipped['link-or-special'] += 1
            continue
        name = entry['path'].rsplit('/', 1)[-1].lower()
        if name in PRIORITY:
            rank = PRIORITY.index(name)
            label = PRIORITY[rank]
        elif SCRIPT.search(name) or entry['mode'] == '100755':
            rank, label = len(PRIORITY), 'script-or-executable'
        else:
            skipped['not-selected'] += 1
            continue
        if not 0 <= entry['size'] <= TEXT_LIMIT:
            skipped['oversize'] += 1
            continue
        candidates.append((rank, index, label, object_id(entry['sha']), entry['size']))

    print(f'Pinned {sha}. Checking up to {MAX_BLOBS} selected blobs.', file=sys.stderr)
    checked = []
    skipped['over-budget'] = max(0, len(candidates) - MAX_BLOBS)
    for _, index, label, blob_id, size in sorted(candidates)[:MAX_BLOBS]:
        try:
            blob = github_json(root + '/git/blobs/' + blob_id, 1024 * 1024)
            if blob.get('sha') != blob_id or blob.get('encoding') != 'base64':
                raise Blocked('Unexpected GitHub blob.')
            content = base64.b64decode(blob['content'].replace('\n', ''), validate=True)
            if len(content) != size:
                raise Blocked('Incomplete GitHub blob.')
            kind, indicators = inspect_bytes(content)
            # Do not feed adversarial file names, code, secrets or instructions into a model.
            checked.append(dict(entry=index, label=label, blob=blob_id, kind=kind, indicators=indicators))
        except (Blocked, OSError, http.client.HTTPException, ValueError, KeyError, TypeError, AttributeError, RecursionError):
            skipped['unread'] += 1
            skipped['not-attempted'] += min(len(candidates), MAX_BLOBS) - len(checked) - 1
            break
    return dict(commit=sha, tree=tree_id, truncated=tree.get('truncated') is not False,
                checked=checked, skipped=dict(skipped), coverage='selected GitHub blobs only')


def validate_response(raw, size):
    if len(raw) > 4096:
        raise Blocked('Worker response exceeded the report budget.')
    report = json.loads(raw)
    hits = report['indicators']
    if (set(report) != {'size', 'sha256', 'kind', 'indicators'}
            or type(report['size']) is not int or report['size'] != size
            or not re.fullmatch('[0-9a-f]{64}', report['sha256']) or report['kind'] not in KINDS
            or not isinstance(hits, dict) or not hits.keys() <= RULES.keys()
            or not all(type(n) is int and 0 < n <= TEXT_LIMIT + 1 for n in hits.values())):
        raise Blocked('Invalid worker report.')
    return report


def verify_container(config, image):
    host = config['HostConfig']
    if not (config['Image'] == image and config['Config']['User'] == '65534:65534'
            and not config['Mounts'] and host['NetworkMode'] == 'none'
            and not host['Privileged'] and host['ReadonlyRootfs']
            and host['CapDrop'] == ['ALL'] and not host.get('CapAdd')
            and host['SecurityOpt'] == ['no-new-privileges']
            and host['Memory'] == 256 * 1024 * 1024 and host['PidsLimit'] == 32
            and host['NanoCpus'] == 1000000000 and host['LogConfig']['Type'] == 'none'):
        raise Blocked('Container did not meet the requested restrictions.')


def regular_file(path):
    target = Path(path)
    if (not target.is_absolute() or '..' in target.parts or str(target).startswith(('//', '\\\\'))
            or (os.name == 'nt' and any(':' in part for part in target.parts[1:]))):
        raise Blocked('Use a local absolute path to one regular file.')
    for part in [*reversed(target.parents), target]:
        metadata = part.lstat()
        if stat.S_ISLNK(metadata.st_mode) or getattr(metadata, 'st_file_attributes', 0) & 0x400:
            raise Blocked('Links and reparse points are not accepted.')
    if not stat.S_ISREG(metadata.st_mode):
        raise Blocked('Expected one regular file, not a directory or device.')
    return metadata


@contextmanager
def open_regular(path, metadata):
    flags = os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_BINARY', 0) | getattr(os, 'O_NONBLOCK', 0)
    with os.fdopen(os.open(path, flags), 'rb') as source:
        opened = os.fstat(source.fileno())
        if (not stat.S_ISREG(opened.st_mode) or not os.path.samestat(metadata, opened)
                or metadata.st_size != opened.st_size or metadata.st_mtime_ns != opened.st_mtime_ns):
            raise Blocked('File changed before inspection.')
        yield source


def prepare_disk(folder, image, expected):
    if not re.fullmatch('[0-9a-f]{64}', expected):
        raise Blocked('Supply the trusted SHA-256 of the compressed guest image.')
    # Authenticate the exact bytes we decompress, not a path that can be reopened.
    with tempfile.TemporaryFile(dir=folder) as snapshot:
        digest = hashlib.sha256()
        with open_regular(image, regular_file(image)) as original:
            while chunk := original.read(1024 * 1024):
                digest.update(chunk)
                snapshot.write(chunk)
        if digest.hexdigest() != expected:
            raise Blocked('Guest image digest mismatch. No VM started.')
        snapshot.seek(0)
        with gzip.GzipFile(fileobj=snapshot, mode='rb') as raw, (folder / 'boot.raw').open('xb') as disk:
            shutil.copyfileobj(raw, disk, 1024 * 1024)


def prepare_launcher(folder, size, env):
    # Only trusted skill sources and the numeric length enter NoCloud provisioning.
    seed = folder / 'seed'
    seed.mkdir()
    (seed / 'meta-data').write_text('instance-id: quarantine-' + secrets.token_hex(16) + '\n')
    # Empty network metadata can leave networkd waiting for a NIC for two
    # minutes. Describe only optional loopback; the launcher attaches no NIC.
    (seed / 'network-config').write_text(
        'version: 2\nethernets:\n  lo:\n    addresses: [127.0.0.1/8, "::1/128"]\n    optional: true\n'
    )
    startup = ['#!/bin/sh', 'umask 077', 'trap "systemctl poweroff --no-block" EXIT',
               'set -e', 'mkdir /run/quarantine']
    for script in ('indicators.py', 'vm_guest.py'):
        startup.extend([f"cat > /run/quarantine/{script} <<'QUARANTINE_SOURCE'",
                        (HERE / script).read_text(encoding='utf-8'), 'QUARANTINE_SOURCE'])
    startup.append(f'/usr/bin/python3 -I -S -B /run/quarantine/vm_guest.py {size}\n')
    (seed / 'user-data').write_text('\n'.join(startup), encoding='utf-8')
    (folder / 'vz.plist').write_bytes(plistlib.dumps({'com.apple.security.virtualization': True}))

    def run(*args):
        subprocess.run(args, cwd=folder, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, check=True, timeout=60)

    run('/usr/bin/xcode-select', '--print-path')
    run('/usr/bin/hdiutil', 'makehybrid', '-quiet', '-iso', '-joliet', '-default-volume-name',
        'cidata', '-o', 'seed.iso', 'seed')
    run('/usr/bin/clang', '-fobjc-arc', '-mmacosx-version-min=13.0', '-framework', 'Foundation',
        '-framework', 'Virtualization', str(HERE / 'macos.m'), '-o', 'launcher')
    run('/usr/bin/codesign', '--force', '--sign', '-', '--entitlements', 'vz.plist', './launcher')


def transfer(proc, path, metadata):
    # The native process has a hard lifetime bound even if guest I/O stalls.
    if proc.stdout.readline(7) != b'READY\n':
        raise Blocked('VM preflight failed. No file sent.')
    print('Guest checks passed. Streaming one file to the unprivileged worker.', file=sys.stderr)
    digest = hashlib.sha256()
    with open_regular(path, metadata) as source:
        remaining = metadata.st_size
        while remaining:
            chunk = source.read(min(65536, remaining))
            if not chunk:
                raise Blocked('File shortened during inspection.')
            proc.stdin.write(chunk)
            digest.update(chunk)
            remaining -= len(chunk)
        proc.stdin.flush()
        if source.read(1) or os.fstat(source.fileno()).st_mtime_ns != metadata.st_mtime_ns:
            raise Blocked('File changed during inspection.')
    raw = proc.stdout.readline(4097)
    if not raw.endswith(b'\n'):
        raise Blocked('Missing or oversized VM report.')
    report = validate_response(raw, metadata.st_size)
    if report['sha256'] != digest.hexdigest():
        raise Blocked('VM report did not match the streamed file.')
    if proc.wait(timeout=30) != 0 or proc.stdout.read(1):
        raise Blocked('VM shutdown or output could not be confirmed.')
    return report


def native_vm(path, image, expected):
    if (sys.platform != 'darwin' or platform.machine() != 'arm64'
            or int(platform.release().split('.')[0]) < 22):
        raise Blocked('Native VM inspection requires Apple Silicon and macOS 13 or later.')
    metadata = regular_file(path)
    if os.path.samestat(metadata, regular_file(image)):
        raise Blocked('The target cannot be the boot image.')
    print('Checking the local image and building a temporary native launcher.', file=sys.stderr)
    with vm_directory() as folder:
        env = {'HOME': str(folder), 'TMPDIR': str(folder), 'PATH': '/usr/bin:/bin:/usr/sbin:/sbin'}
        prepare_disk(folder, image, expected)
        prepare_launcher(folder, metadata.st_size, env)
        print('Starting a disposable VM without network adapters, shares or host sockets.', file=sys.stderr)
        with subprocess.Popen(['./launcher', '--boot'], cwd=folder, env=env, stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL) as proc:
            try:
                report = transfer(proc, path, metadata)
                print('Guest shutdown confirmed.', file=sys.stderr)
                return report
            finally:
                if proc.poll() is None:
                    proc.kill()
                    proc.wait()
                    print('Launcher terminated. Clean guest shutdown unconfirmed.', file=sys.stderr)


@contextmanager
def vm_directory():
    folder = Path(tempfile.mkdtemp(prefix='quarantine-', dir='/private/tmp'))
    print('Private VM directory:', folder, file=sys.stderr)
    try:
        yield folder
    finally:
        try:
            shutil.rmtree(folder)
        except OSError:
            raise Blocked('Cleanup unconfirmed. Check only the reported VM directory.') from None
        print('Temporary VM files removed.', file=sys.stderr)


def local_file(path, image, endpoint):
    # Local Linux-engine endpoints only. Never use the active context or credentials.
    if not re.fullmatch('sha256:[0-9a-f]{64}', image):
        raise Blocked('Supply the full ID of a trusted, preinstalled Python image.')
    if os.name == 'nt':
        if endpoint != 'npipe:////./pipe/docker_engine':
            raise Blocked('Expected the local Docker named pipe.')
    elif not (endpoint.startswith('unix:///') and stat.S_ISSOCK(os.stat(endpoint[7:]).st_mode)):
        raise Blocked('Expected a local Docker Unix socket.')
    executable = shutil.which('docker')
    if not executable or not os.path.isabs(executable) or Path(executable).suffix.lower() in ('.bat', '.cmd'):
        raise Blocked('No trusted native Docker CLI found.')
    metadata = regular_file(path)

    worker = (HERE / 'indicators.py').read_text(encoding='utf-8')
    name = 'quarantine-' + secrets.token_hex(16)
    with tempfile.TemporaryDirectory(prefix='quarantine-') as temp:
        env = {'HOME': temp, 'DOCKER_CONFIG': temp}
        if os.name == 'nt':
            env['SystemRoot'] = os.environ['SystemRoot']

        def docker(*args, stdin=subprocess.DEVNULL, timeout=30):
            result = subprocess.run([executable, '--host', endpoint, *args], cwd=temp, env=env,
                                    stdin=stdin, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                    timeout=timeout, check=True)
            return result.stdout

        print('Creating temporary offline container ' + name, file=sys.stderr)
        container = None
        try:
            created = docker(
                'create', '--pull=never', '--name', name, '--network=none', '--read-only',
                '--no-healthcheck', '--cap-drop=ALL', '--security-opt=no-new-privileges',
                '--user=65534:65534', '--memory=256m', '--pids-limit=32', '--cpus=1',
                '--log-driver=none', '--interactive', '--entrypoint=python3', image,
                '-I', '-S', '-B', '-c', worker, '--stdin',
            )
            if not re.fullmatch(rb'[0-9a-f]{64}', created.strip()):
                raise Blocked('Unexpected container identity.')
            container = created.strip().decode('ascii')
            config, = json.loads(docker('inspect', '--type=container', container))
            if config.get('Id') != container:
                raise Blocked('Container identity changed.')
            verify_container(config, image)
            print('Container settings checked. Streaming one file; no host mounts.', file=sys.stderr)
            with open_regular(path, metadata) as source:
                result = docker('start', '--attach', '--interactive', container, stdin=source, timeout=120)
                return validate_response(result, metadata.st_size)
        finally:
            if container is None:
                print('Creation not confirmed. Check for a leftover named ' + name, file=sys.stderr)
            else:
                remove_container(docker, container, name)


def remove_container(docker, container, name):
    try:
        docker('rm', '--force', '--volumes', container)
        print('Temporary container removed.', file=sys.stderr)
    except (OSError, subprocess.SubprocessError):
        print('Cleanup unverified. Check only this container: ' + name, file=sys.stderr)
        raise Blocked('Container cleanup not confirmed.') from None


def main():
    parser = Parser(prog='quarantine.py', allow_abbrev=False)
    commands = parser.add_subparsers(dest='command', required=True)
    commands.add_parser('doctor', help='List candidates without launching them.')
    remote = commands.add_parser('github', allow_abbrev=False, help='Sample public GitHub text via its API.')
    remote.add_argument('repo', metavar='OWNER/REPO')
    remote.add_argument('--commit')
    remote.add_argument('--allow-github', action='store_true', required=True)
    vm = commands.add_parser('vm', allow_abbrev=False, help='Start a disposable networkless Apple Silicon VM.')
    vm.add_argument('path')
    vm.add_argument('--image', required=True, help='Local trusted gzip-compressed ARM64 Linux raw disk.')
    vm.add_argument('--sha256', required=True, help='Independently verified SHA-256 of the compressed image.')
    vm.add_argument('--allow-vm', action='store_true', required=True)
    local = commands.add_parser('file', allow_abbrev=False, help='Opt in to lower-assurance Docker inspection.')
    local.add_argument('path')
    local.add_argument('--image', required=True)
    local.add_argument('--endpoint', required=True)
    local.add_argument('--allow-container', action='store_true', required=True)
    args = parser.parse_args()
    try:
        if args.command == 'doctor':
            result = discover()
        elif args.command == 'github':
            result = github(args.repo, args.commit)
        elif args.command == 'vm':
            result = native_vm(args.path, args.image, args.sha256)
        else:
            result = local_file(args.path, args.image, args.endpoint)
        print(json.dumps(result, ensure_ascii=True, indent=2))
        return 0
    except Blocked as error:
        print('Inconclusive:', error, file=sys.stderr)
    except (OSError, EOFError, zlib.error, ValueError, TypeError, KeyError, AttributeError, RecursionError,
            http.client.HTTPException, subprocess.SubprocessError, KeyboardInterrupt):
        print('Inconclusive: inspection interrupted or input unavailable. No automatic fallback.', file=sys.stderr)
    return 2


if __name__ == '__main__':
    sys.exit(main())
