import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


RUNNER = Path(__file__).resolve().parents[1] / "scripts/run_strict_unittest.py"


class StrictUnittestRunnerTests(unittest.TestCase):
    def run_fixture(self, body):
        with tempfile.TemporaryDirectory() as directory:
            if body:
                Path(directory, "test_fixture.py").write_text(
                    "import unittest\nclass Fixture(unittest.TestCase):\n" + body,
                    encoding="utf-8",
                )
            return subprocess.run(
                [sys.executable, "-B", str(RUNNER), "-s", directory],
                capture_output=True, text=True, timeout=10,
            )

    def test_pass_and_nonpassing_outcomes(self):
        cases = {
            "pass": ("    def test_case(self): pass\n", 0, "ran=1"),
            "empty": ("", 1, "ran=0"),
            "failure": ("    def test_case(self): self.fail()\n", 1, "failures=1"),
            "error": ("    def test_case(self): raise ValueError()\n", 1, "errors=1"),
            "skip": ("    @unittest.skip('fixture')\n    def test_case(self): pass\n",
                     1, "skipped=1"),
            "expected": ("    @unittest.expectedFailure\n    def test_case(self): self.fail()\n",
                         1, "expected_failures=1"),
            "unexpected": ("    @unittest.expectedFailure\n    def test_case(self): pass\n",
                           1, "unexpected_successes=1"),
        }
        for name, (body, status, count) in cases.items():
            with self.subTest(name=name):
                result = self.run_fixture(body)
                self.assertEqual(result.returncode, status, result.stderr)
                self.assertIn(count, result.stdout)
