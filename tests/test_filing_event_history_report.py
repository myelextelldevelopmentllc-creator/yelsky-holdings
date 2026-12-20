"""Verify source metadata packaging and strict publication cutoffs in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class FilingEventHistoryReport(unittest.TestCase):
    def test_included_documents(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("filing_events.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["filing_events"]
                self.assertTrue(all(r["filed"] < day for r in rows))
                self.assertEqual(len(rows), 9)
                self.assertEqual(sum(len(r["events"]) for r in rows), 11)
                self.assertEqual(rows[1]["link"], "correction")
                self.assertEqual(rows[1]["ref"], rows[0]["accession"])
                self.assertEqual(rows[-1]["link"], "supplement")
                self.assertEqual(rows[-1]["ref"], rows[-2]["accession"])

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2021-07-09", 0),
                           ("2021-07-10", 1),
                           ("2021-07-12", 1),
                           ("2021-07-13", 2),
                           ("2023-09-26", 3),
                           ("2023-12-14", 4),
                           ("2023-12-15", 5),
                           ("2024-02-28", 7),
                           ("2024-12-17", 8),
                           ("2024-12-18", 9)]:
            with self.subTest(day=day):
                self.assertEqual(len(_filed_records("filing_events.json", day)), count)
