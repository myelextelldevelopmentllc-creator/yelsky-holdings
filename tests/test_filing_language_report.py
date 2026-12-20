"""Filed language references in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class LanguageReceiptReport(unittest.TestCase):
    def test_dated_exhibits(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("filing_language_sources.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                pairs = data["filing_languages"]
                self.assertEqual(len(pairs), 2)
                self.assertTrue(all(pair["pair"] == "issuer-filed" for pair in pairs))
                self.assertEqual(pairs[0]["anchors"][0][1], "2006年 月 日")
                self.assertEqual(pairs[1]["cik"], "0001711012")

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2017-04-28", 0), ("2017-04-29", 1),
                           ("2017-10-30", 1), ("2017-10-31", 2)]:
            self.assertEqual(len(_filed_records("filing_language_sources.json", day)), count)
