"""Verify source metadata packaging and strict publication cutoffs in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class CapitalReport(unittest.TestCase):
    def test_included_documents(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("issuer_debt_series.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["issuer_debt_series"]
                self.assertTrue(all(r["filed"] < day for r in rows))
                self.assertEqual(len(rows), 4)
                self.assertEqual(sum(t[2] for t in rows[1]["series"]), 4500)
                self.assertEqual(rows[2]["issue"], rows[1]["accession"])
                for debt in (rows[0], rows[2], rows[3]):
                    self.assertEqual(sum(debt["due"]), debt["principal"])
                    self.assertEqual(debt["carrying"], debt["current"] + debt["noncurrent"])
                    self.assertEqual(debt["assets"], debt["liabilities"] + debt["equity"])

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2024-11-01", 0),
                           ("2024-11-02", 1),
                           ("2025-05-12", 1),
                           ("2025-05-13", 2),
                           ("2025-10-31", 2),
                           ("2025-11-01", 3),
                           ("2026-11-03", 3),
                           ("2026-11-04", 4)]:
            with self.subTest(day=day):
                self.assertEqual(len(_filed_records("issuer_debt_series.json", day)), count)
