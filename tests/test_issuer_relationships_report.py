"""Verify source metadata packaging and strict publication cutoffs in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class IssuerRelationshipsReport(unittest.TestCase):
    def test_included_documents(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))

        self.assertIn("issuer_relationships.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                rows = data["issuer_relationships"]
                self.assertTrue(all(r["filed"] < day for r in rows))
                self.assertEqual(len(rows), 7)
                self.assertEqual(len({(r["accession"], r["document"]) for r in rows}), 7)
                self.assertEqual(rows[0]["period"], "2017-05-18")
                self.assertEqual(rows[-1]["competitor"], "0000077476")
                note = next(r for r in rows if r["kind"] == "ventures")
                self.assertEqual(note["total"], [9274762, 10263233])
                for col, total in enumerate(note["total"], 3):
                    self.assertEqual(sum(e[col] for e in note["ventures"] if e[col] is not None), total)

    def test_cutoff_excludes_same_day(self):
        from research.report import _filed_records
        for day, count in [("2017-05-23", 0),
                           ("2017-05-24", 1),
                           ("2018-02-14", 1),
                           ("2018-02-15", 2),
                           ("2025-02-15", 3),
                           ("2026-02-04", 4),
                           ("2026-02-13", 4),
                           ("2026-02-14", 6),
                           ("2026-02-20", 6),
                           ("2026-02-21", 7)]:
            with self.subTest(day=day):
                self.assertEqual(len(_filed_records("issuer_relationships.json", day)), count)
