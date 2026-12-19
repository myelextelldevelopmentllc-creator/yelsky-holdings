"""Synthetic process-boundary acceptance tests; no private inputs."""
import os
import subprocess
import unittest
from unittest.mock import patch

from research import brain_parser_worker as worker


class ParserBoundaryTests(unittest.TestCase):
    def test_unsupported_platform_fails_closed(self):
        with patch.object(worker, "_supported", return_value=False):
            with self.assertRaisesRegex(worker.ParserError, "^parser_platform_unsupported$"):
                worker.parse_original(b"synthetic", ".txt")

    @unittest.skipUnless(worker._supported(), "Linux resource limits required")
    def test_allowlist_and_input_limits(self):
        for raw, suffix, code in [
            (b"", ".txt", "parser_input_invalid"),
            ("not bytes", ".txt", "parser_input_invalid"),
            (b"synthetic", ".exe", "parser_format_unsupported"),
            (b"synthetic", None, "parser_format_unsupported"),
        ]:
            with self.subTest(code=code):
                with self.assertRaisesRegex(worker.ParserError, "^" + code + "$"):
                    worker.parse_original(raw, suffix)
        with patch.object(worker, "MAX_INPUT", 2):
            with self.assertRaisesRegex(worker.ParserError, "^parser_input_invalid$"):
                worker.parse_original(b"123", ".txt")

    @unittest.skipUnless(worker._supported(), "Linux resource limits required")
    def test_real_process_text_csv_and_redacted_failure(self):
        text, audit = worker.parse_original(b"Fictional source text.", ".txt")
        self.assertEqual(text, "Fictional source text.")
        self.assertEqual(audit["format"], ".txt")
        text, audit = worker.parse_original(b"year,return" + bytes([10]) + b"2025,0.12", ".csv")
        self.assertIn("Row 2:", text)
        self.assertEqual(audit["format"], ".csv")
        with self.assertRaisesRegex(worker.ParserError, "^parser_rejected_or_resource_limit$"):
            worker.parse_original(b"PRIVATE_SYNTHETIC_MARKER" + bytes([255]), ".txt")

    @unittest.skipUnless(worker._supported(), "Linux resource limits required")
    def test_parent_deadline_and_environment_contract(self):
        with patch.dict(os.environ, {"SYNTHETIC_PRIVATE_TOKEN": "not-for-child"}):
            with patch.object(worker.subprocess, "Popen", wraps=subprocess.Popen) as spawn:
                self.assertEqual(worker.parse_original(b"Fictional source.", ".txt")[0],
                                 "Fictional source.")
                kwargs = spawn.call_args.kwargs
                self.assertNotIn("SYNTHETIC_PRIVATE_TOKEN", kwargs["env"])
                self.assertTrue(kwargs["close_fds"])
                self.assertTrue(kwargs["start_new_session"])
                self.assertIn("-I", spawn.call_args.args[0])
        # Zero deadline is deterministic: the freshly spawned interpreter cannot
        # finish before the parent polls. Kill and reap the process group.
        with patch.object(worker, "WALL_SECONDS", 0):
            with self.assertRaisesRegex(worker.ParserError, "^parser_deadline_exceeded$"):
                worker.parse_original(b"Fictional source.", ".txt")
