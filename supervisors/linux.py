"""Exec one trusted supervisor target under Linux Landlock and seccomp, without root."""
import ctypes as c
import errno
import json
import os
import socket
import stat
import struct
import sys


# Linux UAPI: landlock_create_ruleset, landlock_add_rule, landlock_restrict_self.
libc = c.CDLL(None, use_errno=True)
libc.syscall.restype = c.c_long


def syscall(number, *args):
    result = libc.syscall(number, *args)
    if result == -1:
        raise OSError(c.get_errno(), os.strerror(c.get_errno()))
    return result


def landlock(policy, binary):
    if os.uname().machine not in ('aarch64', 'x86_64') or c.sizeof(c.c_void_p) != 8:
        raise RuntimeError('unsupported architecture')
    if syscall(444, None, 0, 1) < 4:
        raise RuntimeError('Landlock ABI 4 required')
    # Handle all filesystem rights through TRUNCATE and both TCP rights (ABI 4).
    fs = (1 << 15) - 1
    execute, write, read, listing, truncate = 1, 2, 4, 8, 1 << 14
    rules = syscall(444, struct.pack('QQ', fs, 3), 16, 0)

    def allow(path, rights):
        fd = os.open(path, os.O_PATH | os.O_CLOEXEC)
        try:
            if not stat.S_ISDIR(os.fstat(fd).st_mode):
                rights &= execute | write | read | truncate
            syscall(445, rules, 1, struct.pack('Qi', rights, fd), 0)
        finally:
            os.close(fd)

    for path in ('/lib', '/lib64', '/usr/lib', '/usr/share', '/etc/ld.so.cache', '/etc/ssl/certs', '/etc/ssl/openssl.cnf',
                 '/etc/localtime', '/etc/nsswitch.conf', '/etc/hosts', '/etc/resolv.conf', '/etc/services',
                 '/etc/passwd', '/dev/urandom', '/dev/random', '/proc/cpuinfo', '/proc/meminfo',
                 '/proc/self/status', '/proc/self/maps', '/sys/devices/system/cpu'):
        if os.path.exists(path):
            allow(path, read | listing)
    loader = '/lib/ld-linux-aarch64.so.1' if os.uname().machine == 'aarch64' else '/lib64/ld-linux-x86-64.so.2'
    allow(loader, execute | read)
    allow('/dev/null', read | write)
    for path in policy.get('read', []):
        allow(path, read | listing)
    for path in policy.get('write', []):
        allow(path, fs & ~execute)
    for path in [binary, *policy.get('children', [])]:
        allow(path, execute | read)
    if 'gateway' in policy:
        syscall(445, rules, 2, struct.pack('QQ', 2, policy['gateway']), 0)
        if policy.get('serve'):
            syscall(445, rules, 2, struct.pack('QQ', 1, 0), 0)
    elif policy.get('https'):
        for port in (53, 443):
            syscall(445, rules, 2, struct.pack('QQ', 2, port), 0)
        # glibc DNS over TCP. UDP sockets remain unavailable.
        os.environ['RES_OPTIONS'] = 'use-vc'
    if libc.prctl(38, 1, 0, 0, 0) != 0:  # PR_SET_NO_NEW_PRIVS
        raise OSError('no_new_privs unavailable')
    syscall(446, rules, 0)
    os.close(rules)


class Comparison(c.Structure):
    _fields_ = [('arg', c.c_uint), ('op', c.c_uint), ('a', c.c_uint64), ('b', c.c_uint64)]


def seccomp(policy):
    lib = c.CDLL('libseccomp.so.2')
    lib.seccomp_init.restype = c.c_void_p
    ctx = c.c_void_p(lib.seccomp_init(0x7fff0000))  # SCMP_ACT_ALLOW
    if not ctx.value:
        raise RuntimeError('seccomp unavailable')

    def deny(name, *conditions, error=errno.EPERM):
        number = lib.seccomp_syscall_resolve_name(name.encode('ascii'))
        args = (Comparison * len(conditions))(*conditions)
        if number == -1 or lib.seccomp_rule_add_array(ctx, 0x50000 | error, number, len(args), args):
            raise RuntimeError('cannot restrict ' + name)

    # Local socket pairs (including inherited Node IPC) need no connect syscall.
    if 'gateway' in policy or policy.get('https'):
        # Landlock only filters TCP. Require TCP (explicit or implicit), not other stream protocols.
        # libseccomp comparisons: GT=6, EQ=4, MASKED_EQ=7.
        deny('socket', Comparison(2, 6, socket.IPPROTO_TCP, 0))
        for protocol in range(1, socket.IPPROTO_TCP):
            deny('socket', Comparison(2, 4, protocol, 0))
        deny('socket', Comparison(0, 6, socket.AF_INET6, 0))
        for family in range(socket.AF_INET6):
            if family != socket.AF_INET:
                deny('socket', Comparison(0, 4, family, 0))
        for kind in range(16):
            if kind != socket.SOCK_STREAM:
                deny('socket', Comparison(1, 7, 15, kind))
    else:
        for name in ('socket', 'connect', 'bind', 'listen'):
            deny(name)
    for name in ('setsid', 'setpgid', 'unshare', 'setns', 'ptrace', 'process_vm_readv',
                 'process_vm_writev', 'pidfd_getfd', 'pidfd_send_signal', 'io_uring_setup'):
        deny(name)
    if 'children' not in policy:
        # Allow threads but no new processes. libc falls back to clone on ENOSYS.
        deny('clone3', error=errno.ENOSYS)
        deny('clone', Comparison(0, 7, 0x10000, 0))  # CLONE_THREAD
        if os.uname().machine == 'x86_64':
            deny('fork')
            deny('vfork')
        for name in ('kill', 'tgkill', 'rt_sigqueueinfo', 'rt_tgsigqueueinfo'):
            deny(name, Comparison(0, 1, os.getpid(), 0))
        deny('tkill')
    if lib.seccomp_load(ctx):
        raise RuntimeError('cannot load seccomp rules')


if __name__ == '__main__':
    try:
        policy = json.loads(sys.argv[1])
        # Port rules don't constrain the destination. Query the current namespace
        # before disabling netlink; /sys/class/net can refer to the original mount.
        if 'gateway' in policy and socket.if_nameindex() != [(1, 'lo')]:
            raise RuntimeError('requires a loopback-only network namespace')
        seccomp(policy)
        landlock(policy, sys.argv[2])
        os.execv(sys.argv[2], sys.argv[2:])
    except Exception as exc:
        print('Linux sandbox unavailable:', exc, file=sys.stderr)
        sys.exit(126)
