"""Check the real package and issuer payload against the dated BEA tables."""
import json
from pathlib import Path
import tomllib
import unittest

from research.report import build_report
from research.service_releases import published_service_releases
import test_research


class ServicePublicationTests(unittest.TestCase):
    def setUp(self):
        self.case = test_research.ResearchTests()
        self.case.setUp()
        self.addCleanup(self.case.tearDown)

    def report(self, name, day):
        path = self.case.path / name / "index.html"
        path.parent.mkdir()
        build_report(self.case.db, path, day, external_data=True)
        return json.loads(path.read_text().split("const report=", 1)[1].split(";\nconst $", 1)[0])

    def test_original_releases_in_report_and_package_only_when_eligible(self):
        rules = tomllib.loads((Path(__file__).resolve().parents[1] / "pyproject.toml").read_text())
        assets = rules["tool"]["setuptools"]["package-data"]["research"]
        self.assertEqual(assets.count("service_releases.json"), 1)
        self.assertNotIn("service_releases", self.report("screen", "2026-12-25"))
        self.case.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        latest = self.report("full", "2026-12-25")["service_releases"]
        self.assertEqual(latest, published_service_releases("2026-12-25"))
        self.assertEqual(len(latest), 11)
        before = self.report("before", "2026-12-08")["service_releases"]
        self.assertEqual(before, latest[:-1])
        self.assertNotIn(latest[-1]["source"], json.dumps(before))
        self.assertEqual(self.report("after", "2026-12-09")["service_releases"], latest)
