"""Check the packaged UK bilateral reader and the filing-day report boundary."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report
from research.uk_trade import published_uk_trade
import test_research


class UKTradeReport(unittest.TestCase):
    def setUp(self):
        self.case = test_research.ResearchTests()
        self.case.setUp()
        self.addCleanup(self.case.tearDown)

    def render(self, day):
        path = self.case.path / ("uk-" + day + ".html")
        build_report(self.case.db, path, day, external_data=True)
        html = path.read_text(encoding="utf-8")
        self.assertEqual(html.count("function appendUKTrade("), 1)
        return json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])

    def test_packaged_assets(self):
        document = (Path(__file__).resolve().parents[1] / "pyproject.toml").read_text()
        files = tomllib.loads(document)["tool"]["setuptools"]["package-data"]["research"]
        self.assertEqual(files.count("uk_trade.js"), 1)
        self.assertEqual(files.count("uk_trade.json"), 1)

    def test_issuer_mode_only_and_day_precision(self):
        self.assertNotIn("uk_trade", self.render("2026-12-25"))
        self.case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        booked = self.render("2026-12-21")
        self.assertEqual(booked["uk_trade"], [])
        packet = self.render("2026-12-22")["uk_trade"]
        self.assertEqual(packet, published_uk_trade("2026-12-22"))
        issue, = packet
        self.assertEqual((issue["published"], issue["start"], issue["end"]),
                         ("2026-12-21", "2025-07-01", "2026-06-30"))
        self.assertEqual(len({country["iso"] for country in issue["partners"]}), 9)
        self.assertIn("Open Government Licence", issue["attribution"])
        for partner in issue["partners"]:
            self.assertNotIn(partner["source"], json.dumps(booked))
        germany, = [partner for partner in issue["partners"] if partner["iso"] == "DEU"]
        self.assertEqual(germany["goods"]["exports"][0][1:4], ["5.0", "billion", "13.4"])
        self.assertEqual(germany["goods"]["imports"][0][1:4], ["18.6", "billion", "24.3"])
