"""Negative controls on the source-to-publication boundary, before JS validation."""
import unittest

import test_filing_view
from research.filing_view import latest_quarterly_filing


class InterimFactIdentity(unittest.TestCase):
    def setUp(self):
        case = test_filing_view.FilingViewTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        self.db = case.db
        self.acc = case.accn
        self.case = case

    def read(self):
        return latest_quarterly_filing(self.db, "0000320193", "2026-11-11")

    def update(self, tag, sql):
        self.db.execute("UPDATE financial_facts SET " + sql + " WHERE accession=? AND tag=?", (self.acc, tag))

    def test_conflicting_frames_do_not_pick_a_winner(self):
        self.case.add_comparison(start="2026-01-01", end="2026-09-30", val=60, frame="equivalent")
        self.assertIn(60, {x["value"] for x in self.read()["facts"]})
        self.case.add_comparison(start="2026-01-01", end="2026-09-30", val=61, frame="different")
        q = self.read()
        self.assertEqual([x["value"] for x in q["facts"] if x["key"] == "revenue"], [20])
        self.assertEqual(q["excluded_facts"], [{"key": "revenue", "basis": "year_to_date",
                                                "reason": "conflicting_observations"}])

    def test_mixed_filing_and_unit_identity(self):
        for tag, sql in [
            ("Assets", "filed_date='2026-11-09'"), ("Assets", "form='10-Q/A'"),
            ("WeightedAverageNumberOfDilutedSharesOutstanding", "taxonomy='dei'"),
            ("EntityCommonStockSharesOutstanding", "value_json='0'"),
            ("EntityCommonStockSharesOutstanding", "value_json='0.4'"),
            ("EntityCommonStockSharesOutstanding", "value_json='9007199254740993'"),
            ("EntityCommonStockSharesOutstanding", "end_date='2026-09-01'"),
            ("Revenues", "end_date='20260930'"),
        ]:
            with self.subTest(tag=tag, sql=sql):
                self.db.execute("SAVEPOINT v")
                try:
                    self.update(tag, sql)
                    facts = self.read()["facts"]
                    self.assertTrue(facts)
                    self.assertNotIn(tag, [x["tag"] for x in facts])
                finally:
                    self.db.execute("ROLLBACK TO v")
                    self.db.execute("RELEASE v")

    def test_historical_balance_and_stub_are_reviewable_but_not_current(self):
        self.update("Assets", "end_date='2025-12-31'")
        self.update("Revenues", "start_date=CASE WHEN start_date='2026-01-01' THEN '2026-01-28' ELSE start_date END")
        view = self.read()
        self.assertEqual({x["value"] for x in view["other_observations"]}, {60, 100})
        self.assertEqual({x["value"] for x in view["facts"]}, {9, 10, 11, 20})
        self.assertEqual(view["comparative_facts"], [])

    def test_later_balance_does_not_displace_the_report_date_or_mix_issuers(self):
        for cik, end, amount in [(320193, "2025-12-31", 101), (789019, "2026-09-30", 102),
                                 (320193, "2026-10-30", 103)]:
            point = {"val": amount, "end": end, "accn": self.acc, "form": "10-Q", "filed": "2026-11-10"}
            payload = {"cik": cik, "facts": {"us-gaap": {"Assets": {"units": {"USD": [point]}}}}}
            test_filing_view.import_companyfacts(self.db, payload, test_filing_view.meta(payload))
        q = self.read()
        self.assertEqual([(f["value"], f["end"]) for f in q["facts"] if f["key"] == "assets"],
                         [(100, "2026-09-30")])
        self.assertEqual(q["excluded_facts"], [{"key": "assets", "basis": "point_in_time",
                                                "reason": "after_report_date"}])
        self.assertEqual([f["value"] for f in q["facts"] if f["key"] == "shares_outstanding"], [9])

    def test_invalid_accession_or_filing_dates(self):
        for sql in ["report_date='2026-09-31'", "report_date='2026-11-11'", "report_date=NULL",
                    "filing_date='2026-10-32'", "accession='0000000000-26-000000'"]:
            with self.subTest(sql=sql):
                self.db.execute("SAVEPOINT v")
                self.db.execute("UPDATE filings SET " + sql + " WHERE accession=?", (self.acc,))
                try:
                    self.assertEqual(self.read()["status"], "unavailable")
                finally:
                    self.db.execute("ROLLBACK TO v")
                    self.db.execute("RELEASE v")

    def _other_sales(self, *, start="2026-01-01", end="2026-09-30", value=44,
                     tag="RevenueFromContractWithCustomerExcludingAssessedTax", frame="second"):
        from research.database import import_companyfacts
        payload = {"cik": 320193, "facts": {"us-gaap": {tag: {"units": {"USD": [
            {"val": value, "accn": self.acc, "form": "10-Q", "filed": "2026-11-10",
             "start": start, "end": end, "frame": frame}]}}}}}
        import_companyfacts(self.db, payload, test_filing_view.meta(payload))

    def test_competing_sales_concepts_do_not_elect_a_segment(self):
        self.case.add_comparison()
        self._other_sales()
        result = self.read()
        self.assertEqual([(x["basis"], x["value"]) for x in result["facts"]
                          if x["key"] == "revenue"], [("three_months", 20)])
        self.assertEqual(result["comparative_facts"], [])
        self.assertEqual(result["excluded_facts"], [
            {"key": "revenue", "basis": "year_to_date", "reason": "conflicting_revenue_concepts"}])
        self.assertIn("shares_outstanding", {x["key"] for x in result["facts"]})

    def test_competing_prior_sales_exclude_comparison_without_removing_current(self):
        self.case.add_comparison()
        self._other_sales(start="2025-01-01", end="2025-09-30")
        result = self.read()
        self.assertEqual(result["comparative_facts"], [])
        self.assertEqual(sorted(x["value"] for x in result["facts"] if x["key"] == "revenue"), [20, 60])
        self.assertIn({"key": "revenue", "basis": "year_to_date", "reason": "conflicting_prior_revenue"},
                      result["excluded_facts"])

    def test_same_amount_different_boundary_is_ambiguous(self):
        self._other_sales(start="2026-01-02", value=60, tag="SalesRevenueNet")
        self.assertNotIn(("revenue", "year_to_date"), {(r["key"], r["basis"]) for r in self.read()["facts"]})

    def test_same_sales_and_dates_are_one_observation_and_preserve_exact_tag_pair(self):
        self._other_sales(value=60)
        self._other_sales(start="2025-01-01", end="2025-09-30", value=42)
        self.case.add_comparison()
        result = self.read()
        self.assertEqual(len(result["comparative_facts"]), 1)
        current = next(r for r in result["facts"] if (r["key"], r["basis"]) == ("revenue", "year_to_date"))
        self.assertEqual(current["tag"], result["comparative_facts"][0]["tag"])
        self.assertEqual(result["excluded_facts"], [])
