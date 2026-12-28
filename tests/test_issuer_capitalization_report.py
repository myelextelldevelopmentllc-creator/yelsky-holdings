"""Public issuer capitalization supplements retain their own SEC release dates."""
import json
from pathlib import Path
import tomllib
import unittest
from unittest.mock import patch

from research.report import _issuer_capitalization, build_report


class IssuerCapitalizationReport(unittest.TestCase):
    def test_unreviewed_receipt_is_not_published(self):
        src = Path(__file__).resolve().parents[1] / "research/issuer_capitalization.json"
        for i in (0, 1):
            for key, value in [("filed", "2026-11-01"), ("page", 5), ("price", 24.02),
                               ("accession", "0000000000-26-000023")]:
                with self.subTest(company=i, field=key):
                    raw = json.loads(src.read_text(encoding="utf-8"))
                    raw[i]["rows"][-1][key] = value
                    with patch.object(Path, "read_text", return_value=json.dumps(raw)):
                        with self.assertRaisesRegex(ValueError, "reviewed capitalization"):
                            _issuer_capitalization("2026-11-02")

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
                # The script must not leak the reviewed key for a later disclosure.
                if day <= "2026-11-02":
                    self.assertNotIn("0000726728-26-000056", html)
                    self.assertNotIn("0001628280-26-068878", html)
                if day == "2026-12-20":
                    self.assertEqual(records[0]["rows"][-1]["enterprise"], 83431)
                    self.assertEqual(records[1]["rows"][-1]["enterprise"], 23650152)
                    self.assertEqual(len(data["fx_reference"]), 14)
                    self.assertEqual(len(data["census_goods"]["tables"]["2026"]), 234)
