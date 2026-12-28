"""Validate the editable CLI workbook against actual retained annual facts."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from openpyxl import load_workbook

from research.database import connect, import_companyfacts, import_submissions
from research.model import build_model
from test_pipeline import meta


class ModelStatementIntegrity(unittest.TestCase):
    def setUp(self):
        self.db = connect(":memory:")
        self.addCleanup(self.db.close)
        files = TemporaryDirectory()
        self.addCleanup(files.cleanup)
        self.path = Path(files.name) / "model.xlsx"
        issuer = {"cik": "0000001234", "name": "Test", "sic": "3571"}
        import_submissions(self.db, issuer, meta(issuer))
        self.db.execute("INSERT INTO listing_snapshots VALUES(?,?,?,?,?,?,?)",
                        ("local", "2026-02-28", "test", "test", "", "", ""))
        self.db.execute("INSERT INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)",
                        ("local", "TEST", "N", "Test", "N", "N", "candidate_common", "test",
                         issuer["cik"], "local"))
        self.base = dict(form="10-K", accn="0000001234-26-000001", filed="2026-02-02",
                         start="2025-01-01", end="2025-12-31")
        self.payment = "PaymentsToAcquirePropertyPlantAndEquipment"
        self.add({"Revenues": 110, "OperatingIncomeLoss": 20,
                  "NetCashProvidedByUsedInOperatingActivities": 22, self.payment: 6})
        self.add({"Revenues": 100}, start="2024-01-01", end="2024-12-31")

    def add(self, values, **changes):
        facts = {key: {"units": {"USD": [dict(self.base, val=amount, **changes)]}}
                 for key, amount in values.items()}
        data = {"cik": 1234, "facts": {"us-gaap": facts}}
        import_companyfacts(self.db, data, meta(data))

    def read(self, day="2026-03-01", **overrides):
        config = self.path.with_suffix(".json")
        config.write_text(json.dumps(overrides))
        build_model(self.db, "TEST", day, self.path, config)
        book = load_workbook(self.path)
        self.addCleanup(book.close)
        return book

    def test_signed_outlay_cannot_inflate_free_cash_but_zero_is_valid(self):
        self.db.execute("UPDATE financial_facts SET value_json='-6' WHERE tag=?", (self.payment,))
        with self.assertRaises(ValueError):
            self.read()
        self.assertFalse(self.path.exists())
        self.db.execute("UPDATE financial_facts SET value_json='0' WHERE tag=?", (self.payment,))
        self.assertEqual(self.read()["Sources"]["B8"].value, 22)

    def test_partial_amendment_cannot_silently_mix_filings(self):
        self.add({self.payment: 2}, form="10-K/A", accn="0000001234-26-000002", filed="2026-02-28")
        original = self.read("2026-02-28")
        self.assertEqual(original["Sources"]["B8"].value, 16)
        self.assertAlmostEqual(original["Assumptions"]["B5"].value, 1.066666666666667)
        with self.assertRaises(ValueError):
            self.read("2026-03-01")
        self.assertEqual(load_workbook(self.path)["Sources"]["B8"].value, 16)

    def test_different_starts_or_disputed_payment_withhold_model(self):
        self.db.execute("UPDATE financial_facts SET start_date='2025-01-02' WHERE tag=?", (self.payment,))
        with self.assertRaises(ValueError):
            self.read()
        self.db.execute("UPDATE financial_facts SET start_date='2025-01-01' WHERE tag=?", (self.payment,))
        self.add({self.payment: 3}, frame="CY2025")
        with self.assertRaises(ValueError):
            self.read()

    def test_unknown_debt_stays_blank_even_with_shares_and_explicit_zero_is_valid(self):
        book = self.read(shares=10)
        self.assertIsNone(book["Assumptions"]["B8"].value)
        self.assertEqual(book["Assumptions"]["B9"].value, 10)
        self.assertEqual(self.read(net_debt=0)["Assumptions"]["B8"].value, 0)
        self.add({"LongTermDebtCurrent": 2, "LongTermDebtNoncurrent": 20,
                  "CashAndCashEquivalentsAtCarryingValue": 10}, start="")
        self.assertEqual(self.read()["Assumptions"]["B8"].value, 12)

    def test_growth_needs_comparable_history_or_explicit_assumptions(self):
        self.assertAlmostEqual(self.read()["Assumptions"]["B2"].value, 0.10)
        self.db.execute("UPDATE financial_facts SET tag='SalesRevenueNet' WHERE end_date='2024-12-31'")
        inputs = self.read()["Assumptions"]
        self.assertEqual(inputs["B2"].value, 0.05)
        self.assertIn("illustrative", inputs["C2"].value.lower())
        self.assertEqual(self.read(revenue_growth=0)["Assumptions"]["B2"].value, 0)

    def test_first_year_and_disputed_prior_both_keep_only_illustrative_growth(self):
        self.add({"Revenues": 10}, start="2024-01-01", end="2024-12-31", frame="CY2024")
        self.assertEqual(self.read()["Assumptions"]["B2"].value, 0.05)
        self.db.execute("DELETE FROM financial_facts WHERE end_date='2024-12-31'")
        first = self.read()
        self.assertEqual(first["Assumptions"]["B2"].value, 0.05)
        self.assertEqual(first["Sources"]["B8"].value, 16)
        self.assertEqual(first["Sources"]["G2"].value, "2025-01-01")
        self.assertEqual(first["Sources"]["H2"].value, "10-K")

    def test_missing_revenue_start_or_conflicting_amount_prevents_valuation(self):
        self.db.execute("UPDATE financial_facts SET start_date='' WHERE tag='Revenues' AND end_date='2025-12-31'")
        with self.assertRaises(ValueError):
            self.read()
        self.db.execute("UPDATE financial_facts SET start_date='2025-01-01' WHERE tag='Revenues' AND end_date='2025-12-31'")
        self.add({"Revenues": 1}, frame="CY2025")
        with self.assertRaises(ValueError):
            self.read()

    def test_one_accession_with_two_filing_days_cannot_establish_the_model(self):
        self.db.execute("UPDATE financial_facts SET filed_date='2026-02-03' WHERE end_date='2024-12-31'")
        with self.assertRaises(ValueError):
            self.read()

    def test_valuation_uses_the_directory_available_by_the_utc_decision_day(self):
        self.db.execute("INSERT INTO listing_snapshots VALUES('future','2026-03-01T19:00:00-05:00','','','','','')")
        self.db.execute("INSERT INTO listing_observations VALUES('future','TEST','N','Future Co',"
                        "'N','N','candidate_common','test','0000001234','local')")
        self.assertEqual(self.read()["Sources"]["D17"].value, "local")
        self.assertEqual(self.read("2026-03-02")["Sources"]["D17"].value, "future")
        with self.assertRaises(ValueError):
            self.read("2026-02-27")
        self.db.execute("UPDATE listing_snapshots SET created_at='2026-02-28' WHERE snapshot_id='future'")
        with self.assertRaises(ValueError):
            self.read()

    def test_source_labels_cannot_become_spreadsheet_formulas(self):
        self.db.execute("UPDATE listing_observations SET security_name='=1+1'")
        cell = self.read()["Sources"]["B16"]
        self.assertEqual((cell.data_type, cell.value), ("s", "=1+1"))

    def test_gross_debt_and_cash_must_be_nonnegative_but_net_cash_is_valid(self):
        balances = {"LongTermDebtCurrent": 0, "LongTermDebtNoncurrent": 2,
                    "CashAndCashEquivalentsAtCarryingValue": 10}
        self.add(balances, start="")
        self.assertEqual(self.read()["Assumptions"]["B8"].value, -8)
        for tag, value in balances.items():
            self.db.execute("UPDATE financial_facts SET value_json='-1' WHERE tag=?", (tag,))
            with self.subTest(tag=tag):
                self.assertIsNone(self.read()["Assumptions"]["B8"].value)
                self.assertEqual(self.read(net_debt=-9)["Assumptions"]["B8"].value, -9)
            self.db.execute("UPDATE financial_facts SET value_json=? WHERE tag=?", (str(value), tag))
