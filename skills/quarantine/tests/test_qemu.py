"""Offline checks: no image downloads, VM launches or real targets."""

import base64
import contextlib
import hashlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import quarantine_qemu as q
import qemu_guest as guest


class QemuTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.path = self.root / 'target.txt'
        self.data = bytes(range(256)) * 49
        self.path.write_bytes(self.data)
        self.digest = hashlib.sha256(self.data).hexdigest()
        self.report = dict(size=len(self.data), indicators={}, kind='opaque', sha256=self.digest)
        self.argv = ['tool', 'vm', str(self.path), '--accel', 'tcg', '--qemu', sys.executable,
                     '--kernel', 'kernel', '--kernel-sha256', 'a'*64,
                     '--initrd', 'initrd.gz', '--initrd-sha256', 'b'*64]
        capture = contextlib.redirect_stderr(io.StringIO())
        capture.__enter__()
        self.addCleanup(capture.__exit__, None, None, None)

    def test_requires_exact_approval(self):
        for suffix in ([], ['--allow-v'], ['--allow-container']):
            with patch.object(sys, 'argv', self.argv + suffix), patch.object(q, 'inspect_file') as start:
                with self.assertRaises(SystemExit) as stopped:
                    q.main()
                self.assertEqual(stopped.exception.code, 2)
                start.assert_not_called()

    def test_doctor_never_runs_a_program(self):
        with patch.object(sys, 'argv', ['tool', 'doctor']), patch.object(q.subprocess, 'Popen') as start, \
                contextlib.redirect_stdout(io.StringIO()) as out:
            self.assertEqual(q.main(), 0)
            self.assertEqual(json.loads(out.getvalue())['isolation'], 'unverified')
            start.assert_not_called()

    def test_no_fallback_when_requested_accelerator_is_unavailable(self):
        with patch.object(sys, 'argv', self.argv + ['--allow-vm']), patch.object(q, 'accelerators', return_value=()), \
                patch.object(q.subprocess, 'Popen') as start:
            self.assertEqual(q.main(), 2)
            start.assert_not_called()

    def test_target_cannot_be_its_own_kernel(self):
        with self.assertRaises(q.Blocked):
            q.snapshot(self.path, self.digest, self.root / 'kernel', self.path.stat())
        self.assertFalse((self.root / 'kernel').exists())

    def test_protocol_preserves_every_byte_across_blocks(self):
        reply = b'READY\nNEXT\nNEXT\n' + json.dumps(self.report).encode() + b'\n'
        proc = Mock(stdin=io.BytesIO(), stdout=io.BytesIO(reply))
        proc.wait.return_value = 0
        self.assertEqual(q.transfer(proc, self.path, self.path.stat()), self.report)
        encoded = proc.stdin.getvalue()
        self.assertNotIn(b'\r', encoded)
        port = Mock()
        stream = io.BytesIO(encoded)
        port.read.side_effect = lambda n: stream.read(min(77, n))
        reader = guest.Input(port)
        self.assertEqual(reader.read(65536) + reader.read(256), self.data)
        self.assertEqual(stream.read(), b'')

    def test_incomplete_block_is_not_a_result(self):
        port = Mock()
        port.read.side_effect = [base64.b64encode(b'one'), b'']
        with self.assertRaises(ValueError):
            guest.Input(port).read(6)

    def test_no_transfer_before_approval_from_guest(self):
        for response in (b'', b'ERROR\n', b'READY\nBAD\n'):
            proc = Mock(stdin=io.BytesIO(), stdout=io.BytesIO(response))
            with self.assertRaises(q.Blocked):
                q.transfer(proc, self.path, self.path.stat())
            self.assertFalse(proc.stdin.getvalue())

    def test_reject_mismatched_report_extra_output_or_failed_shutdown(self):
        reply = b'READY\nNEXT\nNEXT\n' + json.dumps(self.report).encode() + b'\n'
        for response, status in ((reply.replace(self.digest.encode(), b'0'*64), 0),
                                 (reply + b'extra', 0), (reply, 1)):
            proc = Mock(stdin=io.BytesIO(), stdout=io.BytesIO(response))
            proc.wait.return_value = status
            with self.assertRaises(q.Blocked):
                q.transfer(proc, self.path, self.path.stat())

    def test_no_input_if_network_device_visible(self):
        with patch.object(guest.os.path, 'samefile', return_value=True), \
                patch.object(guest.os, 'listdir', return_value=['lo', 'eth0']):
            with self.assertRaises(ValueError):
                guest.check_isolation()


if __name__ == '__main__':
    unittest.main()
