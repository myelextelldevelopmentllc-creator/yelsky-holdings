"""Annual source selection, conflict handling and conservative availability."""
from copy import deepcopy
import unittest

from research.database import import_companyfacts
from research.filing_notes import (
    COMPENSATION, MATURITIES, annual_notes, published_tables, with_period_starts,
)
from research.metrics import annual_metrics


CIK = "0000320193"
AS_OF = "2026-11-17"


class NoteEvidence(unittest.TestCase):
    def setUp(self):
        from test_research import ResearchTests
        case = ResearchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        self.db = case.db
        self.history = annual_metrics(self.db, CIK, AS_OF)["history"]

    def add(self, tag, *records):
        from test_research import meta
        packet = {"cik": 320193, "facts": {"us-gaap": {tag: {"units": {"USD": list(records)}}}}}
        import_companyfacts(self.db, packet, meta(packet))

    def test_period_identity(self):
        original = deepcopy(self.history)
        latest, prior = with_period_starts(self.db, CIK, self.history, AS_OF)
        self.assertEqual(latest["period_starts"]["revenue"], "2025-10-01")
        self.assertEqual(prior["period_starts"]["revenue"], "2024-10-01")
        self.assertNotIn("assets", latest["period_starts"])
        self.assertNotIn("free_cash_flow", latest["period_starts"])
        self.assertEqual(latest["evidence"], self.history[0]["evidence"])
        self.assertEqual(original, self.history)
        for cik, cutoff in ((CIK, "2026-11-01"), ("0000789019", AS_OF)):
            self.assertEqual(with_period_starts(self.db, cik, self.history, cutoff)[0]["period_starts"], {})

    def test_no_guessing(self):
        self.history[0]["values"]["revenue"] = 119
        result = with_period_starts(self.db, CIK, self.history, AS_OF)
        self.assertNotIn("revenue", result[0]["period_starts"])
        self.history[0]["values"]["revenue"] = 120
        common = dict(end="2026-09-30", val=120, accn="accession-2026", form="10-K", filed="2026-11-01")
        self.add("Revenues", dict(common, start="2026-07-01"))
        self.assertEqual(with_period_starts(self.db, CIK, self.history, AS_OF)[0]["period_starts"]["revenue"],
                         "2025-10-01")
        self.add("Revenues", dict(common, start="2025-10-02"))
        result = with_period_starts(self.db, CIK, self.history, AS_OF)
        self.assertNotIn("revenue", result[0]["period_starts"])
        self.assertIn("operating_income", result[0]["period_starts"])

    def test_preserve_retained_period_even_when_comparison_is_unavailable(self):
        from datetime import date, timedelta
        for days in (330, 348, 349, 379, 380):
            start = (date(2026, 9, 30) - timedelta(days=days)).isoformat()
            self.db.execute("UPDATE financial_facts SET start_date=? "
                            "WHERE tag='Revenues' AND accession='accession-2026'", (start,))
            history = annual_metrics(self.db, CIK, AS_OF)["history"]
            result = with_period_starts(self.db, CIK, history, AS_OF)
            self.assertEqual(result[0]["period_starts"]["revenue"], start)

    def test_issuer_and_amendment_selection(self):
        first = dict(end="2026-09-30", form="10-K", filed="2026-11-01", accn="0000320193-26-000024")
        amended = dict(first, form="10-K/A", filed="2026-11-02", accn="0000320193-26-000025")
        self.add(COMPENSATION, dict(first, val=8, start="2025-10-01"),
                 dict(first, val=2, start="2026-07-01"), dict(amended, val=0, start="2025-10-01"))
        for i, tag in enumerate(MATURITIES):
            self.add(tag, dict(first, val=i))
        self.add(MATURITIES[1], dict(first, val=4, frame="CY2026Q3I"))
        self.add(MATURITIES[2], dict(amended, val=3, start="2025-10-01"))
        self.add(MATURITIES[3], dict(amended, val=-1))

        def available(cutoff):
            return annual_notes(self.db, CIK, self.history, cutoff)
        self.assertEqual(available("2026-11-01"), [])
        self.assertEqual(annual_notes(self.db, "0000789019", self.history, AS_OF), [])
        self.assertEqual(annual_notes(self.db, CIK, [], AS_OF), [])
        original, = available("2026-11-02")
        self.assertEqual(original["principal"], [0, None, 2, 3, 4, 5])
        self.assertEqual(original["expense"], 8)
        self.assertEqual(original["start"], "2025-10-01")
        current, same_original = available(AS_OF)
        self.assertEqual(same_original, original)
        self.assertEqual(current["form"], "10-K/A")
        self.assertEqual(current["expense"], 0)
        self.assertNotIn("principal", current)
        self.add(COMPENSATION, dict(amended, val=0, start="2025-10-02"))
        self.assertEqual(available(AS_OF), [original])
        self.add(MATURITIES[0], dict(first, val=25, frame="CY2026Q3I", filed="2026-11-03"))
        self.assertEqual(available(AS_OF), [])

    def test_published_table_cutoff(self):
        self.assertEqual(published_tables("2026-07-29"), [])
        self.assertEqual([r["cik"] for r in published_tables("2026-11-03")], ["0000789019"])
        self.assertEqual({r["cik"] for r in published_tables("2026-11-04")}, {CIK, "0000789019"})
        for record in published_tables(AS_OF):
            self.assertEqual(record["debt"]["total"], sum(record["debt"]["principal"]))
            for axis in ("segments", "geography", "products"):
                self.assertEqual([sum(v) for v in zip(*record[axis]["rows"].values())], record["sales"])
