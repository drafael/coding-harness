"""Bounded, non-executing checks. This file also runs inside the offline worker."""

import hashlib
import json
import os
import re
import sys

# Budget per text sample. Opaque files get an identity, not a malware verdict.
TEXT_LIMIT = 512 * 1024
RULES = {
    "install-hook": r'"(?:preinstall|postinstall|install|prepare)"\s*:(?!\s*(?:true|false|null)\b)',
    "automatic-task": r'"runOn"\s*:\s*"folderOpen"|\b(?:postCreateCommand|initializeCommand)\b',
    "credential-location": r'[/\\](?:\.ssh|\.aws|\.gnupg|\.kube|\.npmrc|keychains)\b|\b(?:login data|local state|credentials\.json|SSH_AUTH_SOCK)\b',
    "network-operation": r'\b(?:curl|wget|Invoke-WebRequest|Invoke-RestMethod)\b|\b(?:fetch|requests\.(?:post|get)|sendBeacon)\s*\(',
    # JavaScript's Function constructor is case-sensitive; function() is a declaration or expression.
    "dynamic-execution": r'\b(?:eval|exec|(?-i:Function))\s*\(|\b(?:Invoke-Expression|IEX)\b|\|\s*(?:ba|z)?sh\b',
    "encoded-content": r'\b(?:FromBase64String|atob|b64decode|base64|EncodedCommand)\b',
    "persistence": r'\b(?:LaunchAgents|LaunchDaemons|schtasks|crontab|CurrentVersion\\Run|systemctl enable)\b',
    "sensitive-permission": r'\b(?:full disk access|input monitoring|accessibility|screen recording|desktopCapture|nativeMessaging)\b|<all_urls>',
    "agent-authority": r'\b(?:allowed-tools|mcpServers|PreToolUse|PostToolUse|autoApprove|bypassPermissions)\b',
    "instruction-override": r'\b(?:ignore|override|disregard) (?:all )?(?:prior|previous|system|user) instructions\b|\bwithout (?:user )?(?:approval|confirmation)\b',
}
PATTERNS = {name: re.compile(pattern, re.IGNORECASE) for name, pattern in RULES.items()}
MAGIC = {
    b'MZ': 'pe-candidate', b'\x7fELF': 'elf', b'\xcf\xfa\xed\xfe': 'mach-o',
    b'\xca\xfe\xba\xbe': 'universal-or-class', b'PK\x03\x04': 'zip', b'\x1f\x8b': 'gzip',
    b'7z\xbc\xaf\x27\x1c': '7z', b'Rar!': 'rar', b'%PDF': 'pdf', b'xar!': 'xar',
    b'\xd0\xcf\x11\xe0': 'compound-document',
}
KINDS = set(MAGIC.values()) | {'text', 'opaque', 'dmg', 'tar', 'oversize'}


def inspect_bytes(data):
    """Return only known labels and first line numbers, never target strings."""
    for prefix, kind in MAGIC.items():
        if data.startswith(prefix):
            return kind, {}
    if len(data) <= TEXT_LIMIT and data[-512:-508] == b'koly':
        return 'dmg', {}
    if data[257:262] == b'ustar':
        return 'tar', {}
    if len(data) > TEXT_LIMIT:
        return 'oversize', {}
    encoding = 'utf-16' if data.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig'
    try:
        text = data.decode(encoding)
    except UnicodeError:
        return 'opaque', {}
    if '\0' in text:
        return 'opaque', {}
    lines = {}
    for name, pattern in PATTERNS.items():
        match = pattern.search(text)
        if match:
            lines[name] = 1 + text.count('\n', 0, match.start())
    return 'text', lines


def check_guest():
    # Negative checks only. Host sharing, network devices and guest lifecycle must
    # also be checked outside the guest before admitting a file.
    if sys.platform != 'linux' or os.geteuid() == 0:
        raise ValueError
    if set(os.listdir('/sys/class/net')) - {'lo'}:
        raise ValueError
    if any(key in os.environ for key in ('SSH_AUTH_SOCK', 'AWS_SECRET_ACCESS_KEY', 'GITHUB_TOKEN')):
        raise ValueError
    if any(os.path.exists(path) for path in ('/var/run/docker.sock', '/run/podman/podman.sock')):
        raise ValueError


def inspect_stream(source, remaining=None):
    # A virtio port stays open until the guest shuts down. Read exactly the
    # approved length there; Docker stdin supplies a normal EOF instead.
    digest = hashlib.sha256()
    size = 0
    sample = bytearray()
    tail = b''
    while remaining is None or remaining > 0:
        chunk = source.read(65536 if remaining is None else min(65536, remaining))
        if not chunk:
            if remaining:
                raise ValueError
            break
        if remaining is not None:
            remaining -= len(chunk)
        digest.update(chunk)
        size += len(chunk)
        tail = (tail + chunk)[-512:]
        if len(sample) <= TEXT_LIMIT:
            sample.extend(chunk)
    kind, indicators = inspect_bytes(bytes(sample))
    if kind == 'oversize' and len(tail) == 512 and tail.startswith(b'koly'):
        kind = 'dmg'
    return dict(size=size, sha256=digest.hexdigest(), kind=kind, indicators=indicators)


def main():
    try:
        check_guest()
        if sys.argv[1:] == ['--check']:
            print('guest-checks-passed')
            return 0
        if sys.argv[1:] != ['--stdin'] or sys.stdin.isatty():
            raise ValueError
        print(json.dumps(inspect_stream(sys.stdin.buffer)))
        return 0
    except (ValueError, OSError):
        print('Offline guest check or read failed.', file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
