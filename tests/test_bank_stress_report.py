"""Check report serialization and release cutoffs for bank stress."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class BankStressReport(unittest.TestCase):
    def test_edition_cutoffs(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("bank_stress.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external, count in [
            ("2025-09-29", False, 0),
            ("2025-09-30", True, 1),
            ("2026-06-23", False, 1),
            ("2026-06-24", True, 2),
        ]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)
                editions = data["bank_stress"]
                self.assertEqual(len(editions), count)
                self.assertTrue(all(item["issued"] <= item["known"] <= day for item in editions))
                if count:
                    self.assertEqual(editions[0]["known"], "2025-09-30")
                    self.assertEqual(len(editions[0]["banks"]), 22)
                if count == 2:
                    self.assertEqual(editions[1]["aggregate"], ["32 banks", 12.8, 12.7, 11.2])
                    self.assertEqual(len(editions[1]["banks"]), 32)
