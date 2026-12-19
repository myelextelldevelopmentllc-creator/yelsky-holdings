"""P0 release-containment acceptance; all fixtures are synthetic, no network."""
import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from research.refresh import build_contained_report, refresh
from research.sec import SECClient, TICKERS_URL
from test_pipeline import SUBMISSIONS, TICKERS
from test_research import fixture_facts

WORKFLOW = Path(".github/workflows/refresh-site.yml")


class ReleaseGateTests(unittest.TestCase):
    def test_workflow_only_manual_and_main_with_explicit_default_false_inputs(self):
        source = WORKFLOW.read_text()
        trigger = source.split("\non:\n", 1)[1].split("\npermissions:", 1)[0]
        self.assertIn("  workflow_dispatch:", trigger)
        for event in ("push", "pull_request", "schedule", "workflow_run", "repository_dispatch"):
            self.assertNotIn("  " + event + ":", trigger)
        inputs = ("build", "free_quota_confirmed", "artifact_rights_confirmed", "deploy",
                  "public_rights_confirmed", "release_security_reviewed")
        for name in inputs:
            self.assertRegex(trigger, rf"(?m)^      {name}:\n        description: [^\n]+\n        type: boolean\n        required: true\n        default: false$")
        condition = next(line.strip()[4:] for line in source.splitlines()
                         if line.startswith("    if:"))
        self.assertEqual(condition, "github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && inputs.build == true && inputs.free_quota_confirmed == true && inputs.artifact_rights_confirmed == true")

    def test_deploy_requires_separate_rights_security_and_successful_same_run(self):
        source = WORKFLOW.read_text()
        build, deploy = source.split("\n  deploy:\n", 1)
        self.assertNotIn("wrangler-action", build)
        self.assertNotIn("CLOUDFLARE_API_TOKEN", build)
        self.assertIn("    needs: refresh\n", deploy)
        condition = next(line.strip()[4:] for line in deploy.splitlines()
                         if line.startswith("    if:"))
        self.assertEqual(condition, "needs.refresh.result == 'success' && github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main' && inputs.deploy == true && inputs.public_rights_confirmed == true && inputs.release_security_reviewed == true && vars.ENABLE_PUBLIC_REFRESH == 'true'")
        self.assertIn("actions/upload-artifact@v4", build)
        self.assertIn("actions/download-artifact@v4", deploy)
        self.assertIn('manifest.get("build_commit") != os.environ["GITHUB_SHA"]', deploy)
        self.assertIn('manifest.get("release_policy") != "sec_listings_only_v1"', deploy)
        self.assertLess(deploy.index("Verify same-run contained artifact"),
                        deploy.index("wrangler-action"))

    def test_no_optional_credentials_fetch_commands_or_cache_restore(self):
        source = WORKFLOW.read_text()
        for marker in ("MASSIVE_API_KEY", "FMP_API_KEY", "FINNHUB_API_KEY", "FRED_API_KEY",
                       "research.massive", "research.fmp", "research.news", "research.fred",
                       "data/raw/market/", "data/raw/macro/", "data/raw/identity/",
                       "steps.market-cache-date.outputs.research_hash"):
            with self.subTest(marker=marker):
                self.assertNotIn(marker, source)
        self.assertIn("research.refresh --sec-listings-only", source)
        self.assertIn("data/raw/sec/submissions.zip", source)
        self.assertIn("data/raw/sec/listings", source)

    def test_isolated_builder_never_reads_parent_raw_and_failure_is_clean(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            raw = root / "raw" / "market"
            raw.mkdir(parents=True)
            old = raw / "fmp-research.json"
            old.write_text("PRIVATE_SYNTHETIC")
            staging = root / "site.building"

            def fake_report(db, output, as_of, *, price_csv, external_data):
                self.assertFalse((output.parent.parent / "raw").exists())
                self.assertIsNone(price_csv)
                self.assertTrue(external_data)
                output.parent.mkdir()
                output.write_text("SEC fixture")
                output.with_suffix(".csv").write_text("SEC fixture")
                return {"html": str(output), "csv": str(output.with_suffix(".csv"))}

            with patch("research.refresh.build_report", side_effect=fake_report):
                report = build_contained_report(None, staging, "2026-11-15")
            self.assertEqual(report["html"], str(staging / "index.html"))
            self.assertEqual(old.read_text(), "PRIVATE_SYNTHETIC")
            self.assertEqual((staging / "index.html").read_text(), "SEC fixture")
            failed = root / "failed.building"
            with patch("research.refresh.build_report", side_effect=ValueError("fixture failure")):
                with self.assertRaisesRegex(ValueError, "fixture failure"):
                    build_contained_report(None, failed, "2026-11-15")
            self.assertFalse(failed.exists())
            self.assertFalse(list(root.glob(".sec-report-*")))

    def test_real_offline_sec_build_preserves_but_does_not_consume_prior_caches(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            client = SECClient("Research fixture research@fixture.invalid", root / "raw" / "sec")
            cached = client._cache_path(TICKERS_URL)
            cached.parent.mkdir(parents=True)
            cached.write_text(json.dumps(TICKERS))
            nasdaq, other = root / "nasdaq.txt", root / "other.txt"
            nasdaq.write_text("Symbol|Security Name|Test Issue|ETF\n"
                              "AAPL|Apple Inc. Common Stock|N|N\n"
                              "File Creation Time: 1115202612:00|||\n")
            other.write_text("ACT Symbol|Security Name|Exchange|ETF|Test Issue\n"
                             "MSFT|Microsoft Common Stock|N|N|N\n"
                             "File Creation Time: 1115202612:00||||\n")
            submissions, facts = root / "submissions.zip", root / "companyfacts.zip"
            with zipfile.ZipFile(submissions, "w") as file:
                file.writestr("CIK0000320193.json", json.dumps(SUBMISSIONS))
            with zipfile.ZipFile(facts, "w") as file:
                file.writestr("CIK0000320193.json", json.dumps(fixture_facts()))
            raw_paths = ["market/massive-eod.json", "market/massive-status.json",
                         "market/massive-history.json", "market/fmp-caps.json",
                         "market/fmp-research.json", "market/massive-splits.json",
                         "market/news.json", "market/authorized-articles.json",
                         "macro/fred.json", "macro/gscpi.json",
                         "macro/world-bank-us-population.json", "identity/gleif-search.json"]
            for name in raw_paths:
                path = root / "raw" / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text("PRIVATE_SYNTHETIC_FORBIDDEN_CACHE")
            with patch.dict("os.environ", {"MASSIVE_API_KEY": "synthetic", "FMP_API_KEY": "synthetic",
                                           "FMP_MARKET_CAPS_ENABLED": "true", "FRED_API_KEY": "synthetic",
                                           "FINNHUB_API_KEY": "synthetic"}), \
                    patch("research.fmp.fetch_caps", side_effect=AssertionError("provider called")), \
                    patch("research.splits.fetch_splits", side_effect=AssertionError("provider called")), \
                    patch("research.gscpi_pilot.refresh_pilot", side_effect=AssertionError("provider called")):
                result = refresh(root, client.contact, submissions, facts, as_of="2026-11-15",
                                 offline=True, sec_listings_only=True, nasdaq_file=nasdaq, other_file=other,
                                 min_candidates=1, min_facts_coverage=.5, max_directory_age_days=365)
            manifest = result["manifest"]
            self.assertEqual(manifest["release_policy"], "sec_listings_only_v1")
            self.assertEqual(manifest["facts_coverage_pct"], 50)
            self.assertEqual(manifest["market_caps"]["available"], 0)
            self.assertEqual(manifest["market_caps"]["status"], "blocked")
            self.assertEqual(manifest["news_status"], "blocked")
            self.assertIsNone(manifest["market_prices"])
            self.assertTrue(manifest["screen_runs"])
            self.assertTrue((root / "site" / "filing-index.json").exists())
            for name in raw_paths:
                self.assertEqual((root / "raw" / name).read_text(), "PRIVATE_SYNTHETIC_FORBIDDEN_CACHE")
            for path in (root / "site").rglob("*"):
                if path.is_file():
                    self.assertNotIn(b"PRIVATE_SYNTHETIC_FORBIDDEN_CACHE", path.read_bytes())
            self.assertFalse((root / "exports" / "market-caps.csv").exists())
