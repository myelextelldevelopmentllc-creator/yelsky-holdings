"""Verify source metadata packaging and strict publication cutoffs in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class EPSDisclosureReport(unittest.TestCase):
    def test_included_documents(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("eps_disclosures.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["eps_disclosures"]
                self.assertTrue(all(r["filed"] < day for r in rows))
                self.assertEqual(len(rows), 6)
                self.assertEqual([r["shares"] for r in rows if "rsu" in r], ["thousands"] * 3)
                self.assertEqual(sum(r["current"]["expense"] for r in rows if "rsu" in r), 10523)
                for r in rows:
                    self.assertLess(r["period"], r["filed"])
                    self.assertEqual(r["period"], r["current"]["end"])
                    for item in (r["current"], r["comparison"]):
                        self.assertEqual(item["basic"] + item["effect"], item["diluted"])
                        numerator = item["earnings"] * (1000 if r["shares"] == "thousands" else 1)
                        self.assertAlmostEqual(numerator / item["diluted"], item["dilutedEPS"], delta=0.005)

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2024-10-30", 0),
                           ("2025-10-29", 1),
                           ("2026-01-30", 2),
                           ("2026-05-01", 3),
                           ("2026-07-31", 4),
                           ("2026-10-28", 5),
                           ("2026-10-29", 6)]:
            with self.subTest(day=day):
                self.assertEqual(len(_filed_records("eps_disclosures.json", day)), count)
