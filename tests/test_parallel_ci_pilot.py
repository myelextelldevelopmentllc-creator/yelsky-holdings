"""Static parity/guard tests. Pilot execution is intentionally manual."""
from pathlib import Path
import re
import unittest

ROOT=Path(__file__).resolve().parents[1]/".github/workflows"
BASE=ROOT/"interface-check.yml"
PILOT=ROOT/"parallel-ci-pilot.yml"


def commands(source):
    return {line.strip() for line in source.splitlines()
            if re.match(r"^          (python3 |node )",line)
            or re.match(r"^        run: (python3 |node )",line)}


class ParallelCIPilotTests(unittest.TestCase):
    def test_all_baseline_test_commands_preserved(self):
        self.assertTrue(commands(BASE.read_text()) <= commands(PILOT.read_text()))

    def test_manual_only_and_explicit_quota_guard(self):
        source=PILOT.read_text()
        events=source.split("on:\n",1)[1].split("permissions:",1)[0]
        self.assertEqual(re.findall(r"^  (\w+):",events,re.M),["workflow_dispatch"])
        self.assertIn("default: false",events)
        guard="inputs.free_quota_confirmed && github.ref == 'refs/heads/main'"
        self.assertEqual(source.count(guard),4)

    def test_parallel_groups_and_combined_gate(self):
        source=PILOT.read_text()
        self.assertEqual(re.findall(r"^  (\w+):$",source.split("jobs:\n",1)[1],re.M),
                         ["python_registry","javascript","browser","combined"])
        self.assertEqual(source.count("needs: [python_registry, javascript, browser]"),1)
        for name in ("PYTHON_RESULT","JS_RESULT","BROWSER_RESULT"):
            self.assertIn('test "$'+name+'" = success',source)
        self.assertEqual(source.count("persist-credentials: false"),3)
        self.assertEqual(source.count("ref: ${{ github.sha }}"),3)
        self.assertNotIn("continue-on-error",source)
