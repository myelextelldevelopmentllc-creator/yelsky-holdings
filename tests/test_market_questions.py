"""Market question evidence keeps observation dates and missing inputs explicit."""
import unittest

from research.market_questions import market_evidence


class MarketEvidenceTests(unittest.TestCase):
    def test_dated_macro_and_single_close_are_not_a_market_trend(self):
        packet = market_evidence("2026-11-23", "snapshot", {
            "status": "available", "series": [{"id": "BAMLH0A0HYM2", "label": "Credit spread",
                "units": "Percent", "status": "available",
                "source": "https://fred.stlouisfed.org/series/BAMLH0A0HYM2",
                "observations": [{"date": "2026-11-20", "value": 3.5},
                                 {"date": "2026-10-01", "value": 3.1},
                                 {"date": "2026-11-24", "value": 5.0}]}]},
            {"SPY": {"close": 500.0, "as_of": "2026-11-20", "source": "Test close"},
             "QQQ": {"close": 600.0, "as_of": "2026-11-24"}},
            {"status": "available", "items": [{"title": "Market risk update", "summary": "Credit spreads",
                "published_at_utc": "2026-11-23T00:00:00Z", "url": "https://example.org/story"}]})
        self.assertEqual(packet["series"][0]["latest"]["value"], 3.5)
        self.assertEqual(packet["series"][0]["comparison"]["value"], 3.1)
        self.assertEqual(set(packet["benchmarks"]), {"SPY"})
        self.assertEqual(len(packet["headlines"]), 1)
        self.assertTrue(any("no verified multi-day" in gap for gap in packet["limits"]))


if __name__ == "__main__":
    unittest.main()
