"""Dated source boundaries in the HTML and split report output."""
from datetime import date, timedelta
import json
from pathlib import Path
import tomllib
import unittest

import test_research
from research.report import build_report
from research.taiwan_trade import published_taiwan_trade


class TaiwanTradeReport(unittest.TestCase):
    def setUp(self):
        self.store = test_research.ResearchTests()
        self.store.setUp()
        self.addCleanup(self.store.tearDown)

    def build(self, day, split=True):
        path = self.store.path / "taiwan.html"
        build_report(self.store.db, path, day, external_data=split)
        raw = path.read_text().partition("const report=")[2].partition(";\nconst $")[0]
        return json.loads(raw)

    def test_licensed_bindings_on_the_issuer_route_only(self):
        rules = tomllib.loads((Path(__file__).resolve().parents[1]/"pyproject.toml").read_text())
        assets = rules["tool"]["setuptools"]["package-data"]["research"]
        self.assertEqual(assets.count("taiwan_trade.json"), 1)
        day = "2026-12-25"
        self.assertNotIn("taiwan_trade", self.build(day))
        self.store.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        packet = self.build(day)
        self.assertEqual(packet["taiwan_trade"], published_taiwan_trade(day))
        self.assertEqual(packet["taiwan_trade"], self.build(day, False)["taiwan_trade"])
        march, october, november = packet["taiwan_trade"]
        self.assertTrue(all(d["license"] == "OGDL-Taiwan-1.0" for d in packet["taiwan_trade"]))
        # Table 9 p.17. The country pairs swap on this page of the source.
        aircraft = march["imports"]["products"][-2]
        names = aircraft["partners"]
        self.assertEqual([aircraft["values"][0][names.index(k)] for k in
                          ("India", "United Kingdom", "Belgium", "Papua New Guinea")],
                         [876, 5522, 899, "－"])
        self.assertEqual(march["unit"], "USD thousands")
        self.assertEqual(november["unit"], "USD millions")
        self.assertEqual(october["exports"]["products"][0]["values"][0][:2], [96760, 32933])
        self.assertEqual(november["imports"]["products"][0]["values"][1][0], 646553)
        self.assertIn("crude_trade", packet)
        self.assertIn("state_releases", packet)

    def test_day_only_report_cannot_publish_intraday_releases_early(self):
        self.store.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        original = published_taiwan_trade("2026-12-25")
        for i, stamp in enumerate(("2026-04-16", "2026-11-09", "2026-12-09")):
            with self.subTest(day=stamp):
                next_day = (date.fromisoformat(stamp) + timedelta(days=1)).isoformat()
                self.assertEqual(self.build(stamp)["taiwan_trade"], original[:i])
                self.assertEqual(self.build(next_day)["taiwan_trade"], original[:i+1])
