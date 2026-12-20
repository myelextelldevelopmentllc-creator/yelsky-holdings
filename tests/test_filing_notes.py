"""Annual source selection, conflict handling and conservative availability."""
from copy import deepcopy
import unittest

from research.database import import_companyfacts
from research.filing_notes import with_period_starts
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
