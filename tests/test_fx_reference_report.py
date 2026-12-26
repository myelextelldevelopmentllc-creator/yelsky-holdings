"""Publication cutoffs in standalone and external reports for the matching weekly edition."""
import json
from pathlib import Path
import tomllib
import unittest

from research.fx_publications import published_fx_reference
from research.report import build_report


class FXReferenceReport(unittest.TestCase):
    def test_federal_and_ecb_vintages(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("fx_reference_editions.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external, count in [
            ("2026-09-20", True, 0),
            ("2026-10-12", False, 3),
            ("2026-10-13", False, 4),
            ("2026-12-13", True, 12),
            ("2026-12-14", True, 13),
            ("2026-12-18", True, 14),
            ("2026-12-20", False, 14),
            ("2026-12-21", True, 15),
            ("2026-12-25", False, 15),
        ]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)
                editions = data["fx_reference"]
                self.assertEqual(len(editions), count)
                self.assertEqual(editions, published_fx_reference(day))
                if day < "2026-12-21":
                    self.assertNotIn("/h10/20261221/", json.dumps(editions))
                else:
                    self.assertEqual(editions[0]["dates"][-1], "2026-12-18")
                    self.assertEqual(editions[0]["rates"][5][-1], "1.0693")
                    self.assertEqual(editions[1]["rates"][0], ["USD", "1.0704"])
                self.assertTrue(all(item["release"] <= day for item in editions))
                self.assertTrue(all(max(item["dates"]) <= item["release"] for item in editions))
                if day == "2026-12-13":
                    self.assertNotIn("2026-12-11", [d for item in editions for d in item["dates"]])
                if day == "2026-12-14":
                    self.assertEqual(editions[0]["dates"][-1], "2026-12-11")
                    self.assertEqual(editions[0]["rates"][5][-1], "1.0790")
                    self.assertNotIn("ECB", [item["source"] for item in editions])
                if day == "2026-12-18":
                    self.assertEqual(editions[0]["anchor"], "EUR")
                    self.assertEqual(editions[0]["rates"][0], ["USD", "1.0704"])
                    self.assertEqual(editions[0]["rates"][1], ["JPY", "172.87"])
                    self.assertEqual(len(data["census_goods"]["tables"]["2026"]), 234)
