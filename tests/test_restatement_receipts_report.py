"""Verify source metadata packaging and strict publication cutoffs in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class RestatementReceiptsReport(unittest.TestCase):
    def test_included_documents(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("restatement_receipts.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["restatement_receipts"]
                self.assertTrue(all(r["filed"] < day for r in rows))
                self.assertEqual(len(rows), 11)
                self.assertEqual(rows[0]["accession"], "0001041657-10-000006")
                self.assertEqual(rows[-1]["accounts"]["nineMonths"]["loss"], [-68123, -32503, -100626])
                self.assertEqual(rows[8]["notice"], rows[7]["accession"])

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2010-04-01", 0),
                           ("2010-07-28", 1),
                           ("2010-08-23", 2),
                           ("2024-02-08", 3),
                           ("2024-11-18", 6),
                           ("2024-11-27", 7),
                           ("2024-12-04", 8),
                           ("2024-12-05", 11)]:
            with self.subTest(day=day):
                self.assertEqual(len(_filed_records("restatement_receipts.json", day)), count)
