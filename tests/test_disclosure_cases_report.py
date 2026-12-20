"""Verify source metadata packaging and strict publication cutoffs in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class DisclosureCaseReport(unittest.TestCase):
    def test_included_documents(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("disclosure_cases.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["disclosure_cases"]
                self.assertTrue(all(r["filed"] < day for r in rows))
                self.assertEqual(len(rows), 10 if external else 11)
                self.assertEqual(rows[0]["accession"], rows[1]["accession"])
                self.assertNotEqual(rows[0]["document"], rows[1]["document"])
                self.assertEqual(rows[-1]["key"], "plan" if external else "supplement")
                self.assertEqual(any("withAttrition" in row.get("workforce", {}) for row in rows),
                                 not external)

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2012-10-24", 0),
                           ("2012-10-25", 2),
                           ("2014-09-29", 3),
                           ("2016-12-20", 4),
                           ("2018-11-05", 5),
                           ("2019-10-22", 6),
                           ("2024-07-31", 7),
                           ("2024-12-04", 8),
                           ("2026-04-07", 9),
                           ("2026-12-14", 10),
                           ("2026-12-15", 11)]:
            with self.subTest(day=day):
                self.assertEqual(len(_filed_records("disclosure_cases.json", day)), count)
