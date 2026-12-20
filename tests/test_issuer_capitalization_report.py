"""Public issuer capitalization supplements retain their own SEC release dates."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class IssuerCapitalizationReport(unittest.TestCase):
    def test_exclusive_filing_dates(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("issuer_capitalization.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external, counts in [
            ("2025-05-05", True, {}),
            ("2025-05-06", False, {"O": 1}),
            ("2026-05-05", True, {"O": 4}),
            ("2026-05-06", True, {"O": 4, "DOC": 1}),
            ("2026-11-02", True, {"O": 6, "DOC": 2}),
            ("2026-11-03", False, {"O": 7, "DOC": 3}),
            ("2026-12-20", True, {"O": 7, "DOC": 3}),
        ]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)
                records = data["issuer_capitalization"]
                self.assertEqual({firm["ticker"]: len(firm["rows"]) for firm in records}, counts)
                for firm in records:
                    self.assertEqual(firm["currency"], "USD")
                    for point in firm["rows"]:
                        self.assertLess(point["filed"], day)
                        self.assertLessEqual(point["period"], point["filed"])
                        self.assertIn(f"/data/{int(firm['cik'])}/", point["index"])
                        self.assertIn(point["accession"].replace("-", ""), point["exhibit"])
                if day == "2026-12-20":
                    self.assertEqual(records[0]["rows"][-1]["enterprise"], 83431)
                    self.assertEqual(records[1]["rows"][-1]["enterprise"], 23650152)
                    self.assertEqual(len(data["fx_reference"]), 14)
                    self.assertEqual(len(data["census_goods"]["tables"]["2026"]), 234)
