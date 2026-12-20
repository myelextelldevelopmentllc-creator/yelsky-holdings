"""Check report serialization and release cutoffs for issuer risk receipts."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class IssuerRiskReceiptsReport(unittest.TestCase):
    def test_edition_cutoffs(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("issuer_risk_receipts.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external, count in [
            ("2025-07-30", False, 0),
            ("2025-07-31", True, 1),
            ("2026-07-29", False, 2),
            ("2026-07-30", True, 3),
            ("2026-11-03", False, 3),
            ("2026-11-04", True, 4),
        ]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)
                editions = data["issuer_risk_receipts"]
                self.assertEqual(len(editions), count)
                self.assertTrue(all(item["end"] <= item["filed"] < day for item in editions))
                if count == 4:
                    self.assertEqual(sum(len(item["items"]) for item in editions), 7)
                    self.assertEqual(editions[-1]["accession"], "0000320193-26-000026")
