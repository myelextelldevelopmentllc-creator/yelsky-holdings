"""Issuer-reported BTC balances in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class DigitalAssetReport(unittest.TestCase):
    def test_issuer_observations(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("digital_asset_filings.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["digital_asset_filings"]
                self.assertEqual(len(rows), 3)
                self.assertTrue(all(row["unit"] == "USD thousands" for row in rows))
                self.assertTrue(all(row["cik"] == "0001050446" for row in rows))
                self.assertEqual(rows[-1]["btc"], 847666)
                self.assertIn("mountDigitalMarketDashboard()", html)

    def test_publication_boundary(self):
        from research.report import _filed_records
        for before, count in [("2026-05-06", 0), ("2026-08-03", 1),
                              ("2026-11-02", 2), ("2026-11-03", 3)]:
            self.assertEqual(len(_filed_records("digital_asset_filings.json", before)), count)
