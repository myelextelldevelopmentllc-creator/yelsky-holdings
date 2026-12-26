"""Exercise BEA editions through actual generated reports and package rules."""
import json
from pathlib import Path
import tomllib
import unittest

import test_research
from research.report import build_report
from research.state_releases import published_state_releases


class StateReleaseReport(unittest.TestCase):
    def setUp(self):
        self.store = test_research.ResearchTests()
        self.store.setUp()
        self.addCleanup(self.store.tearDown)

    def build(self, day):
        path = self.store.path / "regional.html"
        build_report(self.store.db, path, day, external_data=True)
        return json.loads(path.read_text().split("const report=", 1)[1].split(";\nconst $", 1)[0])

    def test_regional_editions_only_in_sec_workstation(self):
        rules = tomllib.loads((Path(__file__).resolve().parents[1]/"pyproject.toml").read_text())
        assets = rules["tool"]["setuptools"]["package-data"]["research"]
        self.assertEqual(assets.count("state_releases.json"), 1)
        day = "2026-12-25"
        self.assertNotIn("state_releases", self.build(day))
        self.store.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        report = self.build(day)
        self.assertEqual(report["state_releases"], published_state_releases(day))
        first, second, third = report["state_releases"]
        self.assertEqual([e["issue"] for e in (first, second, third)], ["BEA 26-10", "BEA 26-54", "BEA 26-56"])
        self.assertEqual(sum(len(e["rows"])*len(e["columns"]) for e in (first, second, third)), 416)
        self.assertEqual(second["columns"], ["realPce", "realIncome", "rpp"])
        self.assertEqual(next(r for r in second["rows"] if r[0] == "DC")[2], 2.5)
        # BEA via FRED KYRPPALL, Dec 10 edition. 90.787 rounded to one decimal.
        self.assertEqual(next(r for r in second["rows"] if r[0] == "KY")[3], 90.8)
        self.assertEqual(third["period"], "2026 Q3")
        self.assertEqual(third["columns"], ["gdp", "income"])
        self.assertEqual(third["rows"][0], ["US", 4.3, 4.3])

    def test_publication_day_precedes_visibility_and_does_not_backfill(self):
        self.store.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        all_editions = published_state_releases("2026-12-25")
        for n, (before, after) in enumerate([("2026-02-19", "2026-02-20"), ("2026-12-10", "2026-12-11"),
                                                ("2026-12-23", "2026-12-24")]):
            with self.subTest(day=before):
                earlier = self.build(before)["state_releases"]
                self.assertEqual(earlier, all_editions[:n])
                self.assertNotIn(all_editions[n]["source"], json.dumps(earlier))
                self.assertEqual(self.build(after)["state_releases"], all_editions[:n+1])
