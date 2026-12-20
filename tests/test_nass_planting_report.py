"""Annual and weekly NASS editions should be filtered before report serialization."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class NASSPlantingReport(unittest.TestCase):
    def test_eligible_editions(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("nass_planting.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-05-26", True), ("2026-06-01", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                archive = data["nass_planting"]
                self.assertEqual(len(archive["progress"]), 33 if external else 34)
                self.assertEqual(archive["progress"][-1]["known"], day)
                self.assertEqual(len(archive["releases"]), 16)
                self.assertTrue(all(row["known"] <= day for key in ("progress", "releases")
                                    for row in archive[key]))
                self.assertEqual("prog2226.pdf" in html, not external)

    def test_reissue_and_week_boundaries(self):
        from research.report import _nass_planting_archive
        for day, last in [("2010-05-23", None), ("2010-05-24", "2010-05-23"),
                          ("2022-05-30", "2022-05-22"), ("2022-05-31", "2022-05-29")]:
            with self.subTest(day=day):
                rows = _nass_planting_archive(day)["progress"]
                self.assertEqual(rows[-1]["week"] if rows else None, last)
        for day, count in [("2011-01-12", 0), ("2011-01-14", 1), ("2015-02-04", 4),
                           ("2015-02-05", 5), ("2024-03-10", 13), ("2024-03-11", 14),
                           ("2026-01-11", 15), ("2026-01-12", 16)]:
            with self.subTest(day=day):
                self.assertEqual(len(_nass_planting_archive(day)["releases"]), count)
