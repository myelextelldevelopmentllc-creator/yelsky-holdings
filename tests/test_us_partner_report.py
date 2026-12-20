"""The two comparison years belong to the same Census release vintage."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class USPartnerReport(unittest.TestCase):
    def test_edition_release_and_packaging(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("census_goods_202610.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-12-07", True), ("2026-12-08", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)
                if day < "2026-12-08":
                    self.assertNotIn("census_goods", data)
                    continue
                edition = data["census_goods"]
                self.assertEqual(edition["release"], "2026-12-08")
                self.assertEqual(edition["units"], "USD millions")
                self.assertEqual(set(edition["tables"]), {"2025", "2026"})
                for year, records in edition["tables"].items():
                    self.assertEqual(len(records), 234)
                    self.assertEqual(len({row[0] for row in records}), 234)
                    self.assertTrue(all(len(row) == 10 for row in records))
                    self.assertEqual(records[0][0], "TOTAL")
                    mexico = next(record for record in records if record[0] == "Mexico")
                    if year == "2026":
                        self.assertEqual(mexico[1:6], [57, 36655.7, 67044, -30388.3, 67489.7])
                        self.assertEqual(records[0][2:5], [227158.9, 387158.9, -159999.9])
                    else:
                        self.assertEqual(mexico[1:6], [62, 29523.7, 48491.3, -18967.6, 48844.5])
