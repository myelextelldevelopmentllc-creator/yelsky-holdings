import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from research.refresh import refresh
from research.sec import SECClient, TICKERS_URL
from test_pipeline import SUBMISSIONS, TICKERS
from test_research import fixture_facts


class RefreshTests(unittest.TestCase):
    def test_offline_refresh_and_failed_build_preserves_site(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            client = SECClient("Michael Yelizarov michael.yelizarov@icloud.com", root / "raw" / "sec")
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
            args = dict(as_of="2026-11-15", offline=True, nasdaq_file=nasdaq,
                        other_file=other, min_candidates=1, min_facts_coverage=.5,
                        max_directory_age_days=365)
            result = refresh(root, client.contact, submissions, facts, **args)
            self.assertEqual(result["manifest"]["facts_coverage_pct"], 50)
            self.assertEqual(set(p.name for p in (root / "site").iterdir()),
                             {"index.html", "index.csv", "index-financials", "index-data", "refresh.json", "AI_USER_GUIDE.md", "PASSION_PROJECT_PLAYBOOK.md", "INVESTMENT_DECISION_TEMPLATE.md", "SAMPLE_RESEARCH_CASE.md", "PROJECT_OVERVIEW.md", "filing-index.json", "market-evidence.json"})
            original = (root / "site" / "index.html").read_bytes()
            from unittest.mock import patch
            with patch("research.refresh.validate_site_assets", side_effect=ValueError("Asset too large")):
                with self.assertRaisesRegex(ValueError, "Asset too large"):
                    refresh(root, client.contact, submissions, facts, **args)
            self.assertEqual((root / "site" / "index.html").read_bytes(), original)
            with self.assertRaisesRegex(ValueError, "coverage"):
                refresh(root, client.contact, submissions, facts,
                        **dict(args, min_facts_coverage=.75))
            self.assertEqual((root / "site" / "index.html").read_bytes(), original)


if __name__ == "__main__":
    unittest.main()
