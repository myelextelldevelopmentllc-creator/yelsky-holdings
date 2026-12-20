"""Public offer and proceeds evidence in both report formats."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report


class OfferReceiptReport(unittest.TestCase):
    def test_dated_public_offers(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        root = Path(__file__).resolve().parents[1]
        package = tomllib.loads((root / "pyproject.toml").read_text(encoding="utf-8"))
        self.assertIn("offer_receipts.json", package["tool"]["setuptools"]["package-data"]["research"])
        for day, external in [("2026-11-17", True), ("2026-12-20", False)]:
            with self.subTest(day=day, external=external):
                folder = case.path / day
                folder.mkdir()
                dest = folder / "index.html"
                build_report(case.db, dest, day, external_data=external)
                html = dest.read_text(encoding="utf-8")
                data = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
                self.assertEqual(data["as_of"], day)

                self.assertEqual(len(data["offer_receipts"]), 13)
                self.assertTrue(all(record["filed"] < day for record in data["offer_receipts"]))
                self.assertEqual(data["offer_receipts"][0]["cik"], "0001021444")
                self.assertEqual(data["offer_receipts"][-1]["reported_net"], 46500000)

    def test_exclusive_reports_and_attachment_scope(self):
        from research.report import _filed_records
        from unittest.mock import patch

        def read(day):
            return _filed_records("offer_receipts.json", day)

        self.assertEqual(read("2004-12-28"), [])
        self.assertEqual(len(read("2007-03-29")), 1)
        self.assertEqual(len(read("2007-03-30")), 2)
        self.assertNotIn("Final result", {r["step"] for r in read("2023-08-10")})
        self.assertNotIn("Completion", {r["step"] for r in read("2023-08-11")})
        self.assertIn("Completion", {r["step"] for r in read("2023-08-12")})
        self.assertEqual(len(read("2024-03-18")), 11)
        self.assertEqual(len(read("2024-03-19")), 13)
        row = read("2024-03-19")[0]
        for records in [[row, row], [], [{**row, "filed": "2026-02-29"}],
                        [{**row, "cik": "0000000000"}], [{**row, "accession": "wrong"}],
                        [{**row, "document": "../escape.htm"}]]:
            with self.subTest(payload=records), patch.object(Path, "read_text", return_value=json.dumps(records)):
                with self.assertRaises(ValueError):
                    read("2026-12-20")
