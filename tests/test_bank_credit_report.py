"""Check report serialization and release cutoffs for bank credit."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class FDICCreditReport(unittest.TestCase):
    def test_edition_cutoffs(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("bank_credit.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external, count in [
            ("2026-05-26", False, 0),
            ("2026-05-27", True, 1),
            ("2026-11-02", False, 2),
            ("2026-11-24", True, 3),
            ("2026-12-01", False, 4),
        ]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)
                editions = data["bank_credit"]
                self.assertEqual(len(editions), count)
                self.assertTrue(all(item["issued"] <= item["known"] <= day for item in editions))
                if count:
                    self.assertEqual(editions[0]["rows"][-1][3], 13692553)
                if count >= 3:
                    self.assertEqual(len(editions[2]["rows"]), 43)
                    self.assertEqual(editions[2]["rows"][-1][3], 14195756.741)
                if count == 4:
                    self.assertEqual(editions[3]["codes"], ["MPRIME", "GS3M"])
