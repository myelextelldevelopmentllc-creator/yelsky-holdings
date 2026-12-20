"""Verify source metadata packaging and strict publication cutoffs in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class BoardElectionsReport(unittest.TestCase):
    def test_included_documents(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("board_elections.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["board_elections"]
                self.assertTrue(all(r["filed"] < day for r in rows))
                self.assertEqual([r["form"] for r in rows], ["DEF 14A", "8-K"] * 3)
                self.assertEqual(sum(len(r.get("compensation", [])) for r in rows), 16)
                for proxy, vote in zip(rows[::2], rows[1::2]):
                    self.assertEqual(proxy["accession"], vote["proxy"])
                    self.assertEqual(proxy["period"], vote["period"])
                    self.assertEqual(proxy["cik"], "0000320193")
                    self.assertEqual(set(d["name"] for d in proxy["nominees"]),
                                     set(d["name"] for d in vote["elected"]))
                    self.assertLess(proxy["filed"], vote["filed"])
                    self.assertEqual(sum(vote["auditor"]), sum(vote["advisory"]))

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2024-01-11", 0),
                           ("2024-02-28", 1),
                           ("2024-02-29", 2),
                           ("2025-02-25", 3),
                           ("2026-01-08", 4),
                           ("2026-02-24", 5),
                           ("2026-02-25", 6)]:
            with self.subTest(day=day):
                self.assertEqual(len(_filed_records("board_elections.json", day)), count)
