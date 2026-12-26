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
