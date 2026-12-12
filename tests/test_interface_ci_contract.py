"""Regression guard for comprehensive interface CI coverage on test-only edits.

Uses the workflow's deliberately simple block layout, without a YAML package
or any network request. A layout change fails closed until this guard is reviewed.
"""
from datetime import datetime, timezone
from pathlib import Path
import hashlib
import os
import subprocess
import sys
import venv
import io
import json
import tempfile
from unittest.mock import patch
import re
import unittest


WORKFLOW = Path(__file__).resolve().parents[1] / ".github/workflows/interface-check.yml"
ACTIVATION_REF = "refs/heads/intake/interface-ci-v2-activation-20261209"
REPOSITORY = "myelextelldevelopmentllc-creator/yelsky-holdings"


def assert_trigger_contract(source):
    event = re.search(r"(?ms)^on:\n(.*?)^(?:permissions|jobs):", source)
    if not event or re.findall(r"(?m)^  (\w+):", event[1]) != ["workflow_dispatch"]:
        raise ValueError("activation requires a manual-only trigger")
    if "options: [observe, browser-provenance, full]" not in event[1]:
        raise ValueError("activation modes changed")
    for mode in ("observe", "browser-provenance", "full"):
        guard = (f"    if: github.event_name == 'workflow_dispatch' && "
                 f"github.repository == '{REPOSITORY}' && github.ref == '{ACTIVATION_REF}' "
                 f"&& inputs.mode == '{mode}'")
        if source.count(guard) != 1:
            raise ValueError(f"exact activation job guard missing for {mode}")


class InterfaceCIContractTests(unittest.TestCase):
    def test_manual_exact_ref_and_mode_only(self):
        source = WORKFLOW.read_text(encoding="utf-8")
        assert_trigger_contract(source)
        for event in ("push", "pull_request", "pull_request_target", "workflow_run"):
            with self.subTest(event=event), self.assertRaisesRegex(ValueError, "manual-only"):
                assert_trigger_contract(source.replace("on:\n", f"on:\n  {event}:\n", 1))
        with self.assertRaisesRegex(ValueError, "exact activation job guard"):
            assert_trigger_contract(source.replace(ACTIVATION_REF, "refs/heads/main", 1))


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
            self.assertEqual(section.count("run: exit 1"), 1)
        self.assertIn("permissions:\n      contents: read", source[full:])
        self.assertEqual(source.count("${{ github.token }}"), 1)
        self.assertLess(source.index("Verify full grant"), source.index("STAGING_TOKEN:"))
        self.assertNotIn("run: exit 1", source[full:])
        self.assertNotIn("continue-on-error:", source)
        self.assertNotIn("if: always()", source)
        for section in (source[observe:provenance], source[provenance:full], source[full:]):
            self.assertRegex(section, r"steps:\n      - name: Verify prospective grant|steps:\n      - name: Verify full grant")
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
        self.assertEqual(code["API_CALLS"], code["CANDIDATE_ELIGIBLE"] + 7)
        self.assertIn("tests/test_gleif_pilot.py", code["DELTA"])
        self.assertIn("tests/test_installed_wheel_assets.py", code["DELTA"])
        self.assertEqual(len(code["DELTA"]), 8)
        with patch.object(code["urllib"].request, "build_opener") as factory:
            get = code["api_client"]("fixture")
            with self.assertRaisesRegex(SystemExit, "unexpected Git API request"):
                get("git/refs/heads/main", 16)
            factory.return_value.open.assert_not_called()

    def test_exact_activation_ancestry_and_path_scope(self):
        code = inline_program("def partition")
        tested = {"parents": [{"sha": code["SUCCESSOR"]}]}
        successor = {"sha": code["SUCCESSOR"], "parents": [{"sha": code["CHECKPOINT"]}],
                     "tree": {"sha": code["SUCCESSOR_TREE"]}}
        checkpoint = {"sha": code["CHECKPOINT"], "parents": [{"sha": code["BASE"]}],
                      "tree": {"sha": code["CHECKPOINT_TREE"]}}
        code["verify_ancestry"](tested, successor, checkpoint)
        for arguments in (
            ({"parents": [{"sha": code["CHECKPOINT"]}]}, successor, checkpoint),
            (tested, {**successor, "tree": {"sha": "a" * 40}}, checkpoint),
            (tested, successor, {**checkpoint, "parents": [{"sha": "a" * 40}]}),
        ):
            with self.subTest(arguments=arguments), self.assertRaisesRegex(SystemExit, "mismatch"):
                code["verify_ancestry"](*arguments)
        self.assertEqual(code["ACTIVATION_PATHS"], {
            ".github/workflows/interface-check.yml", "tests/test_interface_ci_contract.py",
        })

    def test_full_success_depends_on_all_checkout_and_external_flows(self):
        source = WORKFLOW.read_text()
        checkout = source.index("Run approved filtered comprehensive CI")
        external = source.index("Run four external installed-wheel browser flows")
        success = source.index("Record successful full acceptance")
        self.assertLess(checkout, external)
        self.assertLess(external, success)
        code = inline_program("def execute_flows")
        self.assertEqual(set(code["FLOWS"]), {"dashboard", "openfigi-review", "market-views", "terminal"})
        for files in code["FLOWS"].values():
            self.assertIn(files[0], source[checkout:external])
        for path, digest in code["FIXTURE_SHA256"].items():
            self.assertEqual(hashlib.sha256((WORKFLOW.parents[2] / path).read_bytes()).hexdigest(), digest)

    def test_external_dispatch_rejects_missing_flow_and_propagates_exit(self):
        code = inline_program("def execute_flows")
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            checkout = WORKFLOW.parents[2]
            site = root / "site"
            (site / "research").mkdir(parents=True)
            (site / "research/__init__.py").touch()
            with patch.object(code["sysconfig"], "get_path", return_value=str(site)), \
                 patch.object(code["subprocess"], "run", return_value=subprocess.CompletedProcess([], 9)) as invoke, \
                 patch.dict(os.environ, {}, clear=True):
                with patch.dict(code["FLOWS"], {"dashboard": code["FLOWS"]["dashboard"]}, clear=True):
                    with self.assertRaisesRegex(SystemExit, "flow inventory mismatch"):
                        code["execute_flows"](checkout, root / "missing")
                invoke.assert_not_called()
                with self.assertRaisesRegex(SystemExit, "failed: dashboard"):
                    code["execute_flows"](checkout, root / "failed")
                invoke.assert_called_once()
                self.assertEqual(invoke.call_args.args[0][1:3], ["-I", "-B"])

    def test_external_wrapper_pins_import_origin_and_denies_checkout_access(self):
        code = inline_program("def execute_flows")
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            checkout = root / "checkout"
            checkout.mkdir()
            sensitive = checkout / "forbidden.txt"
            sensitive.write_text("sentinel")
            fixture = root / "fixtures"
            fixture.mkdir()
            environment = root / "venv"
            venv.EnvBuilder(with_pip=False).create(environment)
            python = environment / "bin/python"
            site = Path(subprocess.check_output(
                [python, "-I", "-B", "-c", 'import sysconfig; print(sysconfig.get_path("purelib"))'],
                text=True).strip())
            (site / "research").mkdir()
            (site / "research/__init__.py").write_text("VALUE = 42\n")
            wrapper = root / "wrapper.py"
            wrapper.write_text(code["WRAPPER"])
            driver = fixture / "driver.py"
            command = [python, "-I", "-B", wrapper, checkout, driver.name]
            env = {key: value for key, value in os.environ.items() if key != "PYTHONPATH"}
            for script, expected in (
                ("import research; assert research.VALUE == 42", None),
                (f"open({str(sensitive)!r}).read()", "checkout access rejected"),
                (f"import sys; sys.path.insert(0, {str(checkout)!r})", "checkout is on sys.path"),
            ):
                with self.subTest(expected=expected):
                    driver.write_text(script)
                    result = subprocess.run(command, cwd=fixture, env=env, text=True, capture_output=True, timeout=10)
                    if expected is None:
                        self.assertEqual(result.returncode, 0, result.stderr)
                    else:
                        self.assertNotEqual(result.returncode, 0)
                        self.assertIn(expected, result.stderr)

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
        ref = ACTIVATION_REF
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
        event = {"repository": {"full_name": repo}, "inputs": {"mode": "observe"},
                 "ref": ref.removeprefix("refs/heads/")}
        now = datetime(2026, 12, 9, tzinfo=timezone.utc)
        self.assertEqual(parse(env, event, now), grant)
        for kind in ("push", "pull_request", "pull_request_target"):
            with self.subTest(kind=kind), self.assertRaisesRegex(SystemExit, "manual dispatch required"):
                parse({**env, "GITHUB_EVENT_NAME": kind}, event, now)
        with self.assertRaisesRegex(SystemExit, "unexpected dispatch ref"):
            parse(env, {**event, "ref": "main"}, now)
        for untrusted_mode in ("delete", "push"):
            with self.subTest(mode=untrusted_mode), self.assertRaisesRegex(SystemExit, "unknown CI mode"):
                parse(env, {**event, "inputs": {"mode": untrusted_mode}}, now)
        with self.assertRaisesRegex(SystemExit, "invalid approval identity"):
            parse({**env, "CI_V2_GRANT": json.dumps({**grant, "quota_sha256": ""})}, event, now)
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
