"""Check report serialization and release cutoffs for reported dependencies."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class ReportedDependenciesReport(unittest.TestCase):
    def test_edition_cutoffs(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("reported_dependencies.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external, count in [
            ("2024-10-24", False, 0),
            ("2025-01-30", True, 2),
            ("2026-02-13", False, 5),
            ("2026-02-14", True, 6),
            ("2026-03-26", False, 7),
            ("2026-03-27", True, 8),
        ]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)
                editions = data["reported_dependencies"]
                self.assertEqual(len(editions), count)
                self.assertTrue(all(item["end"] <= item["filed"] < day for item in editions))
                if count == 8:
                    self.assertEqual(sum(len(item["observations"]) for item in editions), 13)
                    self.assertEqual(editions[-1]["observations"][0]["percent"], 26)
