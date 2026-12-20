"""Verify source metadata packaging and strict publication cutoffs in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class VenueVolumeReport(unittest.TestCase):
    def test_included_documents(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("venue_volume_reports.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["venue_volume_reports"]
                self.assertTrue(all(r["filed"] < day for r in rows))
                self.assertEqual([r["cik"] for r in rows], ["0001758730", "0001278021"])
                self.assertEqual(rows[0]["volume"]["Total rates"][1], 125463492)
                self.assertEqual(rows[1]["volume"]["Total rates"][1], 1806677)

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2026-10-29", 0),
                           ("2026-10-30", 1),
                           ("2026-11-06", 1),
                           ("2026-11-07", 2)]:
            with self.subTest(day=day):
                self.assertEqual(len(_filed_records("venue_volume_reports.json", day)), count)
