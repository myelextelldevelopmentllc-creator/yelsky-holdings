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

    def test_missing_and_invalid_marks_never_claim_coverage(self):
        invalid = {"SPY": {"close": True, "as_of": "2026-12-24"},
                   "QQQ": {"close": 1, "as_of": "2026-02-30"},
                   "DIA": {"close": 1, "as_of": ""},
                   "IWM": {"close": 0, "as_of": "2026-12-24"}}
        for prices in (None, {}, invalid):
            packet = market_evidence("2026-12-25", "snap", None, prices, None)
            self.assertEqual(packet["benchmarks"], {})
            self.assertNotIn("Only one dated close", " ".join(packet["limits"]))
        for bad in (False, float("nan"), float("inf"), -1, "4.55", 10**500):
            packet = market_evidence("2026-12-25", "snap", None, {
                "SPY": {"as_of": "2026-12-25", "close": bad},
                "DIA": {"as_of": "2024-02-29", "close": 25.5, "source": "Test"}}, None)
            self.assertEqual(list(packet["benchmarks"]), ["DIA"])
        for day in ("20261225", "2026-W52-5", "2026-02-29", None):
            with self.assertRaises(ValueError):
                market_evidence(day, "snap", None, {}, None)

    def test_headline_cutoff_uses_utc_before_selecting_six(self):
        bad = ["2026-12-25T23:30:00-01:00", "2026-12-26T00:00:00Z", "2026-02-30T03:00:00Z",
               "2026-12-25", "2026-12-25T00:00:00", "2026-12-25T12:00:00+00:60",
               "2026-12-24T24:00:00Z", "", "broken", 1, None]
        good = ["2026-12-26T00:30:00+01:00", "2026-12-25T23:59:59.999999Z", "2026-12-25T00:00:00+00:00"]
        items = [{"title": "Market release", "published_at_utc": t, "summary": "Test",
                  "url": "https://example.org/fixture", "authorized_article": {"text": "excluded"}} for t in bad+good]
        items += [{"title": "Credit "+str(i), "published_at_utc": "2026-12-24T12:00:00Z"} for i in range(8)]
        news = {"status": "available", "items": items}
        selected = market_evidence("2026-12-25", "snap", None, {}, news)["headlines"]
        self.assertEqual(len(selected), 6)
        self.assertEqual([h["published_at_utc"] for h in selected[:3]],
                         ["2026-12-25T23:30:00Z", good[1], "2026-12-25T00:00:00Z"])
        self.assertEqual(selected[-1]["title"], "Credit 2")
        self.assertTrue(all("authorized_article" not in item for item in selected))
        self.assertEqual(market_evidence("2026-12-25", "snap", None, {}, dict(news, status="stale"))["headlines"], [])

    def test_provided_receipt_limits_retained_observations_and_headlines(self):
        stamps = ["2026-12-25T11:00:00.000002Z", "2026-12-25T11:00:00.000001Z",
                  "2026-12-11T11:00:00.000001Z", "2026-12-11T11:00:00Z"]
        feed = {"status": "available", "retrieved_at_utc": stamps[1],
                "items": [{"title": "Market fixture", "published_at_utc": t} for t in stamps]}
        macro = {"status": "available", "retrieved_at_utc": "2026-12-24T12:00:00Z",
                 "series": [{"id": "TEST", "observations": [{"date": "2026-12-25", "value": 1}]}]}
        packet = market_evidence("2026-12-25", "snap", macro, {}, feed)
        self.assertEqual(packet["series"], [])
        self.assertEqual([h["published_at_utc"] for h in packet["headlines"]], stamps[1:3])
        for receipt in ("2026-12-26T00:00:00Z", "invalid"):
            altered = dict(feed, retrieved_at_utc=receipt)
            self.assertEqual(market_evidence("2026-12-25", "snap", None, {}, altered)["headlines"], [])

    def test_blocked_future_and_conflicting_macro_observations(self):
        rows = [{"date": d, "value": v} for d, v in [
            ("2026-12-26", 5), ("2026-12-25", True), ("2026-12-24", 30), ("2026-12-24", 31),
            ("2026-12-23", -0.12), ("2026-12-23", -0.12), ("2026-12-22", 6), ("2026-11-23", 0),
            ("2026-02-30", 8), ("20261220", 7)]]
        series = {"id": "DGS10", "status": "available", "observations": rows}
        feed = {"status": "available", "series": [series], "retrieved_at_utc": "2026-12-25T12:30:00Z"}
        for invalid in (None, [], {"status": "available", "series": {}},
                        dict(feed, status="rights_blocked"), dict(feed, series=[dict(series, status="rights_blocked")]),
                        dict(feed, retrieved_at_utc="2026-12-26T00:00:00Z"), dict(feed, retrieved_at_utc="undated")):
            self.assertEqual(market_evidence("2026-12-25", "snap", invalid, {}, None)["series"], [])
        for values in (rows, list(reversed(rows))):
            packet = market_evidence("2026-12-25", "snap", dict(feed, series=[dict(series, observations=values)]), {}, None)
            self.assertEqual(packet["series"][0]["latest"], {"date": "2026-12-23", "value": -0.12})
            self.assertEqual(packet["series"][0]["comparison"], {"date": "2026-11-23", "value": 0})
        self.assertIsNone(market_evidence("2026-12-25", "snap", dict(feed, status="rights_blocked"),
                                          {}, None)["macro_retrieved_at_utc"])


if __name__ == "__main__":
    unittest.main()
