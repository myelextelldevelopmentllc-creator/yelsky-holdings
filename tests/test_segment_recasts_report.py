"""Verify source metadata packaging and strict publication cutoffs in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class SegmentRecastsReport(unittest.TestCase):
    def test_included_documents(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("segment_recasts.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["segment_recasts"]
                self.assertTrue(all(r["filed"] < day for r in rows))
                self.assertEqual(len(rows), 5)
                self.assertEqual(rows[3]["recastOf"], rows[0]["accession"])
                self.assertEqual(rows[3]["results"][1]["total"], rows[0]["results"][0]["total"])
                for entry in rows:
                    self.assertEqual(entry["unit"], "USD millions")
                    self.assertEqual(entry["ends"][0], entry["period"])
                    self.assertEqual(len(entry["ends"]), len(entry["results"]))
                    for x in entry["results"]:
                        self.assertEqual(sum(x["countries"]), x["total"])
                        self.assertEqual(sum(x["revenue"]), x["total"])
                        corp = x["central"]["income"] if x["central"] else 0
                        self.assertEqual(sum(x["income"]) + corp, x["operating"])

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2025-10-29", 0),
                           ("2025-10-31", 1),
                           ("2026-07-29", 2),
                           ("2026-10-28", 3),
                           ("2026-11-03", 4),
                           ("2026-11-04", 5)]:
            with self.subTest(day=day):
                self.assertEqual(len(_filed_records("segment_recasts.json", day)), count)
