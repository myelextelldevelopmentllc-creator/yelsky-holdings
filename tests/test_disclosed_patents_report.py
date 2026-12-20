"""Verify source metadata packaging and strict publication cutoffs in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class DisclosedPatentsReport(unittest.TestCase):
    def test_included_documents(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("disclosed_patents.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["disclosed_patents"]
                self.assertTrue(all(r["filed"] < day for r in rows))
                self.assertEqual([r["form"] for r in rows], ["10-K", "10-K", "10-Q", "10-Q"])
                for annual, update in zip(rows[:2], rows[2:]):
                    self.assertEqual(update["annual"], annual["accession"])
                    self.assertEqual(update["cik"], annual["cik"])
                    self.assertIn(update["product"], [p["name"] for p in annual["products"]])
                patents = [(a["region"], a["number"]) for r in rows[:2]
                           for p in r["products"] for a in p["items"]]
                self.assertEqual(len(patents), 41)
                self.assertEqual(len(set(patents)), 38)

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2026-02-19", 0),
                           ("2026-02-26", 1),
                           ("2026-11-03", 2),
                           ("2026-11-09", 3),
                           ("2026-11-10", 4)]:
            with self.subTest(day=day):
                self.assertEqual(len(_filed_records("disclosed_patents.json", day)), count)
