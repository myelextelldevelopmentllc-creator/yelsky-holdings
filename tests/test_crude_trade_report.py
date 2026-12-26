"""Test distribution, report boundaries and original FT900 Exhibit 17a cells."""
import json
from pathlib import Path
import tomllib
import unittest

from research.crude_trade import published_crude_trade
from research.report import build_report
import test_research


class CrudeTradeReport(unittest.TestCase):
    def setUp(self):
        self.case = test_research.ResearchTests()
        self.case.setUp()
        self.addCleanup(self.case.tearDown)

    def payload(self, day):
        path = self.case.path / ("trade-" + day + ".html")
        build_report(self.case.db, path, day, external_data=True)
        return json.loads(path.read_text().split("const report=", 1)[1].split(";\nconst $", 1)[0])

    def test_feed_routing_and_packaging(self):
        rules = tomllib.loads((Path(__file__).resolve().parents[1] / "pyproject.toml").read_text())
        assets = rules["tool"]["setuptools"]["package-data"]["research"]
        self.assertEqual(assets.count("crude_trade.json"), 1)
        self.assertNotIn("crude_trade", self.payload("2026-12-25"))
        self.case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        full = self.payload("2026-12-25")
        self.assertEqual(full["crude_trade"], published_crude_trade("2026-12-25"))
        self.assertEqual(len(full["crude_trade"]), 10)
        # Country origin in October by 1,000 barrels, customs $000, CIF $000.
        rows = full["crude_trade"][-1]["rows"]
        total, canada = (next(r for r in rows if r["name"] == key) for key in ("Total", "Canada"))
        self.assertEqual([total[k][0] for k in ("barrels", "customs", "cif")],
                         [180254, 15546211, 16177193])
        self.assertEqual([canada[k][0] for k in ("barrels", "customs", "cif")],
                         [116419, 9396646, 9806010])
        self.assertEqual(next(r for r in rows if r["name"] == "Russia")["barrels"][0], "(-)")
        self.assertIn("motor_trade", full)
        self.assertIn("service_releases", full)

    def test_report_day_excludes_the_revised_month_too(self):
        self.case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        before = self.payload("2026-12-08")["crude_trade"]
        after = self.payload("2026-12-09")["crude_trade"]
        self.assertEqual(before, after[:-1])
        self.assertEqual(after[-1]["periods"], ["2026-10", "2026-09", "2026 YTD 10"])
        self.assertNotIn(after[-1]["source"], json.dumps(before))
        self.assertEqual(before[-1]["month"], "2026-09")
