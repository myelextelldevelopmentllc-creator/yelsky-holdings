"""Regression guard for comprehensive interface CI coverage on test-only edits.

Uses the workflow's deliberately simple block layout, without a YAML package
or any network request. A layout change fails closed until this guard is reviewed.
"""
from datetime import datetime, timezone
from pathlib import Path
import io
import json
import tempfile
from unittest.mock import patch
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
    "requirements/ci-linux-py312.txt",
    "scripts/run_strict_unittest.py",
}


def event_block(source, event):
    match = re.search(
        r"^  " + re.escape(event) + r":\s*\n"
        r"((?:^ {4,}[^\n]*\n|^\n)*)",
        source, flags=re.MULTILINE,
    )
    if not match:
        raise ValueError("missing or changed event layout: " + event)
    return match.group(1)


def event_paths(block):
    paths = re.search(r"^    paths:\n((?:^      - [^\n]+\n)+)",
                      block, flags=re.MULTILINE)
    if not paths:
        raise ValueError("missing event path list")
    return {line.strip()[2:].strip().strip("'\"")
            for line in paths.group(1).splitlines()}


def assert_trigger_contract(source):
    for event in ("pull_request", "push"):
        block = event_block(source, event)
        if re.findall(r"(?m)^    branches:[^\n]*$", block) != ["    branches: [main]"]:
            raise ValueError(event + " must filter exactly main before job allocation")
        paths = event_paths(block)
        missing = REQUIRED_PATHS - paths
        if missing:
            raise ValueError(event + " missing required paths: " + ", ".join(sorted(missing)))
        if any(path.startswith("!") for path in paths):
            raise ValueError(event + " has unreviewed negative path filters")


class InterfaceCIContractTests(unittest.TestCase):
    def test_every_test_path_is_covered_on_pr_and_main_push(self):
        source = WORKFLOW.read_text(encoding="utf-8")
        assert_trigger_contract(source)
        self.assertIn("github.event.pull_request.base.ref == 'main'", source)
        self.assertIn("github.event.pull_request.head.repo.full_name == github.repository", source)
        self.assertIn('scripts/run_strict_unittest.py -s tests', source)

    def test_pr_filter_rejects_missing_or_expanded_main_boundary(self):
        source = WORKFLOW.read_text(encoding="utf-8")
        marker = "  pull_request:\n    branches: [main]\n"
        self.assertIn(marker, source)
        for replacement in ("  pull_request:\n", "  pull_request:\n    branches: [main, release]\n"):
            with self.subTest(replacement=replacement), self.assertRaisesRegex(ValueError, "pull_request"):
                assert_trigger_contract(source.replace(marker, replacement, 1))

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


def inline_program(marker):
    source = WORKFLOW.read_text()
    match = re.search(r"<<'PY'\n(.*?)\n {10}PY(?:\n|$)", source, re.S)
    while match:
        script = "\n".join(line[10:] for line in match[1].splitlines())
        if marker in script:
            namespace = {"__name__": "ci_contract_fixture"}
            exec(compile(script, str(WORKFLOW), "exec"), namespace)
            return namespace
        source = source[match.end():]
        match = re.search(r"<<'PY'\n(.*?)\n {10}PY(?:\n|$)", source, re.S)
    raise AssertionError("inline program missing: " + marker)


class TrustedWorkflowTests(unittest.TestCase):
    def test_tokenless_jobs_and_deliberate_stops(self):
        source = WORKFLOW.read_text()
        headers = ("  observe:\n", "  browser-provenance:\n", "  full:\n")
        observe, provenance, full = (source.index(header) for header in headers)
        for section, timeout in ((source[observe:provenance], 5), (source[provenance:full], 15)):
            self.assertIn("permissions: {}", section)
            self.assertIn(f"timeout-minutes: {timeout}", section)
            self.assertNotIn("github.token", section)
            self.assertEqual(section.count("run: exit 1"), 2)
        self.assertIn("permissions:\n      contents: read", source[full:])
        self.assertEqual(source.count("${{ github.token }}"), 1)
        self.assertLess(source.index("Verify full grant"), source.index("STAGING_TOKEN:"))
        self.assertEqual(source[full:].count("run: exit 1"), 2)
        for forbidden in ("actions/checkout", "actions/setup-python", "actions/upload-artifact",
                          "playwright install", "id-token:", "pull_request_target:", "secrets."):
            self.assertNotIn(forbidden, source)

    def test_required_suites_and_package_controls_are_retained(self):
        source = WORKFLOW.read_text()
        for command in ("-m research.registry_validation", "test_sec_market_caps.py",
                        "test_price_refresh_recovery.py", "scripts/check_javascript.py",
                        "browser_dashboard.py", "browser_openfigi_review.py",
                        "browser_market_views.py", "browser_terminal.py",
                        "--require-hashes --only-binary=:all:", "--no-build-isolation --no-deps",
                        "project wheel member mismatch", "RECORD digest mismatch",
                        '-m pip check', 'shutil.which("chromium")',
                        'playwright_runtime.chromium.launch'):
            with self.subTest(command=command):
                self.assertIn(command, source)
        self.assertLess(source.index("project wheel member mismatch"),
                        source.index('-m pip install --no-index --no-deps'))

    def test_successor_inventory_and_bounded_api_requests(self):
        code = inline_program("def partition")
        self.assertEqual(code["BASE_ELIGIBLE"], 456)
        self.assertEqual(code["CANDIDATE_ELIGIBLE"], 460)
        self.assertEqual(code["API_CALLS"], code["CANDIDATE_ELIGIBLE"] + 4)
        self.assertIn("tests/test_gleif_pilot.py", code["DELTA"])
        self.assertIn("tests/test_installed_wheel_assets.py", code["DELTA"])
        self.assertEqual(len(code["DELTA"]), 8)
        with patch.object(code["urllib"].request, "build_opener") as factory:
            get = code["api_client"]("fixture")
            with self.assertRaisesRegex(SystemExit, "unexpected Git API request"):
                get("git/refs/heads/main", 16)
            factory.return_value.open.assert_not_called()

    def test_installed_gate_runs_after_verified_wheel_and_before_browser(self):
        source = WORKFLOW.read_text(encoding="utf-8")
        gate = source.index("Verify installed wheel assets outside the checkout")
        self.assertLess(source.index("project wheel member mismatch"), gate)
        self.assertLess(gate, source.index("Verify browser runtime and both synthetic launch routes"))
        self.assertIn('-I -B test_installed_wheel_assets.py --installed-root "$installed_root"', source)
        self.assertIn("project wheel record inventory changed", source)
        self.assertIn("strict test module inventory changed", source)

    def test_prospective_grant_rejects_identity_attempt_expiry_and_ambient_token(self):
        parse = inline_program("def grant_for")["grant_for"]
        repo = "myelextelldevelopmentllc-creator/yelsky-holdings"
        ref = "refs/heads/intake/interface-ci-v2-shared-prerequisites-20261208"
        wf = repo + "/.github/workflows/interface-check.yml@" + ref
        env = {"GITHUB_EVENT_NAME": "workflow_dispatch", "GITHUB_REPOSITORY": repo,
               "GITHUB_REF": ref, "GITHUB_SHA": "a" * 40, "GITHUB_WORKFLOW_SHA": "a" * 40,
               "GITHUB_WORKFLOW_REF": wf, "GITHUB_RUN_ID": "23", "GITHUB_RUN_ATTEMPT": "1"}
        grant = {"event": "workflow_dispatch", "mode": "observe", "ref": ref, "repository": repo,
                 "tested_sha": "a" * 40, "workflow_sha": "a" * 40, "workflow_ref": wf,
                 "attempt": 1, "max_minutes": 5, "incremental_cost": 0,
                 "base": inline_program("def partition")["BASE"],
                 "tree": "c" * 40, "python": "3.12.14", "expires_at": "2026-12-09T00:10:00+00:00"}
        for key in ("workflow_sha256", "authority_sha256", "quota_sha256", "trigger_sha256"):
            grant[key] = "d" * 64
        env["CI_V2_GRANT"] = json.dumps(grant)
        event = {"repository": {"full_name": repo}, "inputs": {"mode": "observe"}}
        now = datetime(2026, 12, 9, tzinfo=timezone.utc)
        self.assertEqual(parse(env, event, now), grant)
        with self.assertRaisesRegex(SystemExit, "grant baseline mismatch"):
            parse({**env, "CI_V2_GRANT": json.dumps({**grant, "base": "b" * 40})}, event, now)
        for key, value in (("GITHUB_RUN_ATTEMPT", "2"), ("GH_TOKEN", "fixture"),
                           ("GITHUB_WORKFLOW_SHA", "0" * 40), ("GITHUB_REF", "refs/heads/main")):
            with self.subTest(key=key), self.assertRaises(SystemExit):
                parse({**env, key: value}, event, now)
        with self.assertRaises(SystemExit):
            parse(env, event, datetime(2026, 12, 10, tzinfo=timezone.utc))
        with self.assertRaises(SystemExit):
            parse(env, {**event, "inputs": {"mode": "browser-provenance"}}, now)

    def test_partition_rejects_denied_alias_and_unapproved_leaves_before_staging(self):
        code = inline_program("def partition")
        self.assertTrue(code["safe_path"]("yelsky holdings update"))
        self.assertFalse(code["safe_path"](" trailing "))
        denied = [{"path": path, "type": "blob", "mode": "100644", "sha": oid, "size": size}
                  for path, (oid, size) in code["DENY"].items()]
        folders = [{"path": path, "type": "tree", "mode": "040000"}
                   for path in ("data", "data/raw", "data/raw/sec", "data/raw/sec/listings")]
        allowed = {"path": "safe.py", "type": "blob", "mode": "100644", "sha": "a" * 40, "size": 1}
        tree = {"truncated": False, "tree": folders + denied + [allowed]}
        self.assertEqual(code["partition"](tree), {"safe.py": ("a" * 40, 1)})
        for altered in ({**allowed, "sha": denied[0]["sha"]}, {**allowed, "path": "SAFE.py"},
                        {**allowed, "path": "../unsafe.py"}, {**allowed, "path": "caf\xe9.py"},
                        {**allowed, "mode": "120000"}, {**allowed, "path": "data/extra"},
                        {"path": "unused", "type": "tree", "mode": "040000"}):
            with self.subTest(altered=altered), self.assertRaises(SystemExit):
                code["partition"]({**tree, "tree": tree["tree"] + [altered]})
        with self.assertRaises(SystemExit):
            code["partition"]({**tree, "truncated": True})
        with self.assertRaises(SystemExit):
            code["partition"]({**tree, "tree": folders + [{**denied[0], "sha": "a" * 40}, denied[1], allowed]})

    def test_readback_rejects_extra_directory_and_wrong_blob(self):
        code = inline_program("def verify_staged")
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = root / "safe.py"
            path.write_bytes(b"abc")
            path.chmod(0o644)
            leaves = {"safe.py": (code["git_blob"](b"abc"), 3)}
            code["verify_staged"](root, leaves)
            (root / "empty").mkdir()
            with self.assertRaises(SystemExit):
                code["verify_staged"](root, leaves)
            (root / "empty").rmdir()
            path.write_bytes(b"bad")
            with self.assertRaises(SystemExit):
                code["verify_staged"](root, leaves)

    def test_browser_routes_reject_unapproved_redirect_and_stop_before_next_request(self):
        from urllib.error import HTTPError

        code = inline_program("def acquire")
        first = next(iter(code["ROUTES"].values()))[0]
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            with patch.object(code["signal"], "signal"), patch.object(code["signal"], "setitimer"), \
                 patch.object(code["urllib"].request, "build_opener") as factory:
                factory.return_value.open.side_effect = HTTPError(
                    first, 302, "fixture", {"Location": "https://example.invalid/archive"}, io.BytesIO()
                )
                with self.assertRaisesRegex(SystemExit, "route or redirect rejected"):
                    code["acquire"](root)
                factory.return_value.open.assert_called_once_with(first, timeout=30)
            self.assertEqual(list(root.iterdir()), [])


if __name__ == "__main__":
    unittest.main()
