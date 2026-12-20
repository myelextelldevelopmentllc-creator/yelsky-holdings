"""Dated residential electricity data in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class ResidentialElectricityReport(unittest.TestCase):
    def test_report_includes_only_public_editions(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("residential_electricity.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-23", True), ("2026-11-24", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                editions = data["residential_electricity"]
                self.assertTrue(all(row["available"] <= day for row in editions))
                self.assertTrue(all(len(row["rows"]) == 51 for row in editions))
                self.assertEqual(len(editions), 3 if external else 4)
                self.assertEqual(editions[0]["rows"][0], ["01", 1701, 1798, 1443, 24, 22, 36])
                prices = [item for item in editions if item["key"] == "price"]
                if external:
                    self.assertEqual(prices, [])
                else:
                    self.assertIn(["15", 3953, 4831], prices[0]["rows"])

    def test_eligibility_uses_edition_not_the_observation_year(self):
        from research.report import _residential_electricity
        for day, count in [("2025-01-31", 0), ("2025-02-01", 1),
                           ("2025-09-10", 1), ("2025-09-11", 2),
                           ("2025-10-06", 2), ("2025-10-07", 3),
                           ("2026-11-23", 3), ("2026-11-24", 4)]:
            with self.subTest(day=day):
                self.assertEqual(len(_residential_electricity(day)), count)
        with self.assertRaises(ValueError):
            _residential_electricity("2026-02-29")
