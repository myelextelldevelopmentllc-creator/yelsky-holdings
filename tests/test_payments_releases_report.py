"""Check report serialization and release cutoffs for payments releases."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class InternationalAccountsReport(unittest.TestCase):
    def test_edition_cutoffs(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("payments_releases.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external, count in [
            ("2025-09-22", True, 7),
            ("2026-01-13", False, 8),
            ("2026-01-14", True, 9),
            ("2026-12-17", False, 12),
            ("2026-12-18", True, 13),
        ]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)
                editions = data["payments_releases"]
                self.assertEqual(len(editions), count)
                self.assertTrue(all(item["issued"] <= item["known"] <= day for item in editions))
                for item in editions:
                    self.assertEqual(item["at"][:10], item["known"])
                    self.assertEqual(len(item["rows"]), 2)
                if count == 13:
                    self.assertEqual(editions[-1]["rows"][0]["current"], -361.410)
                    self.assertEqual(editions[-1]["rows"][1]["current"], -259.961)
