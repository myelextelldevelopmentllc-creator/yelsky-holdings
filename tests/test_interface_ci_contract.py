"""Regression guard for comprehensive interface CI coverage on test-only edits.

Uses the workflow's deliberately simple block layout, without a YAML package
or any network request. A layout change fails closed until this guard is reviewed.
"""
from pathlib import Path
import re
import unittest


WORKFLOW = Path(__file__).resolve().parents[1] / ".github/workflows/interface-check.yml"
REQUIRED_PATHS = {
    "research/**",
    "tests/**",
    "cloudflare/**",
    "docs/blueprint/*.csv",
    "docs/blueprint/legacy_parity_contract.json",
    "pyproject.toml",
    ".github/workflows/interface-check.yml",
}


def event_paths(source, event):
    match = re.search(
        r"^  " + re.escape(event) + r":\s*\n"
        r"((?:^ {4,}[^\n]*\n|^\n)*)",
        source, flags=re.MULTILINE,
    )
    if not match:
        raise ValueError("missing or changed event layout: " + event)
    block = match.group(1)
    paths = re.search(r"^    paths:\n((?:^      - [^\n]+\n)+)",
                      block, flags=re.MULTILINE)
    if not paths:
        raise ValueError("missing event path list: " + event)
    return {line.strip()[2:].strip().strip("'\"")
            for line in paths.group(1).splitlines()}


def assert_trigger_contract(source):
    for event in ("pull_request", "push"):
        missing = REQUIRED_PATHS - event_paths(source, event)
        if missing:
            raise ValueError(event + " missing required paths: " + ", ".join(sorted(missing)))
    # A later negated pattern could undo the broad tests/** coverage.
    for event in ("pull_request", "push"):
        if any(path.startswith("!") for path in event_paths(source, event)):
            raise ValueError(event + " has unreviewed negative path filters")


class InterfaceCIContractTests(unittest.TestCase):
    def test_every_test_path_is_covered_on_pr_and_main_push(self):
        source = WORKFLOW.read_text(encoding="utf-8")
        assert_trigger_contract(source)
        self.assertRegex(source, r"(?m)^    branches: \[main\]$")
        self.assertIn("python3 -m unittest discover -s tests -v", source)

    def test_missing_glob_on_either_event_is_detected(self):
        source = WORKFLOW.read_text(encoding="utf-8")
        glob = "      - 'tests/**'\n"
        self.assertEqual(source.count(glob), 2)
        for index in (source.index(glob), source.rindex(glob)):
            with self.subTest(index=index), self.assertRaises(ValueError):
                assert_trigger_contract(source[:index] + source[index + len(glob):])

    def test_negated_path_filter_is_detected(self):
        source = WORKFLOW.read_text(encoding="utf-8")
        changed = source.replace("      - 'tests/**'\n",
                                 "      - 'tests/**'\n      - '!tests/test_quant_*'\n", 1)
        with self.assertRaises(ValueError):
            assert_trigger_contract(changed)


if __name__ == "__main__":
    unittest.main()
