"""The final score must replay from the exact saved, supported percentiles."""
import csv
import json
from pathlib import Path
import tempfile
import unittest

from research.database import connect, import_companyfacts, import_submissions
from research.screening import run_screens
from test_pipeline import meta
from test_research import fixture_facts


class PublicationTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.db = connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.execute("INSERT INTO listing_snapshots VALUES(?,?,?,?,?,?,?)",
                        ("five", "2026-11-15", "test", "test", "test", "", ""))
        for i, net in enumerate((1, 2, 3, 5, 4), 1):
            cik, ticker = f"{i:010d}", f"T{i}"
            issuer = dict(cik=cik, name=ticker, sic="3571")
            import_submissions(self.db, issuer, meta(issuer))
            self.db.execute("INSERT INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)",
                            ("five", ticker, "N", ticker, "N", "N", "candidate_common", "test", cik, "test"))
            facts = dict(fixture_facts(), cik=i, entityName=ticker)
            tags = facts["facts"]["us-gaap"]
            tags["OperatingIncomeLoss"]["units"]["USD"][1]["val"] = i
            tags["NetIncomeLoss"]["units"]["USD"][1]["val"] = net
            import_companyfacts(self.db, facts, meta(facts))

    def publish(self, weights, minimum):
        config = self.root / "config.json"
        config.write_text(json.dumps(dict(min_peers=5, strategies=dict(
            custom=dict(weights=weights, min_weight_coverage=minimum)))))
        run = run_screens(self.db, config, "2026-11-15", self.root / "sample.csv")["runs"][0]
        with open(run["output"], newline="") as stream:
            row = next(r for r in csv.DictReader(stream) if r["ticker"] == "T5")
        return run["run_id"], row

    def test_half_cent_survives_omission_reordering_and_republication(self):
        # 90 and 70 on the two observed factors. (34.24275 + 36.36675) / .90 = 78.455
        weights = dict(operating_margin=.380475, net_margin=.519525, fcf_yield=.1)
        original, row = self.publish(weights, .9)
        self.assertEqual(row["score"], "78.46")
        self.assertNotIn("fcf_yield", json.loads(row["components_json"]))
        self.assertEqual(self.publish(dict(reversed(weights.items())), .9)[1]["score"], "78.46")
        self.assertEqual(self.publish(weights, .91)[1]["reason"], "insufficient_factor_coverage")
        score, config = self.db.execute(
            "SELECT score,config_json FROM screen_runs JOIN screen_results USING(run_id) "
            "JOIN securities USING(security_id) WHERE run_id=? AND ticker='T5'", (original,)).fetchone()
        self.assertEqual(score, 78.46)
        self.assertEqual(json.loads(config)["strategy"]["score_version"], "weighted-percentiles-half-up-v1")

    def test_exact_relative_coverage_tolerance_and_no_covered_factors(self):
        for w, expected in ((.69999999, "90.0"), (.69999998, "")):
            _, row = self.publish(dict(operating_margin=w, fcf_yield=1-w), .7)
            self.assertEqual(row["score"], expected)
        _, row = self.publish(dict(fcf_yield=1), 1e-9)
        self.assertEqual(row["score"], "")
        self.assertEqual(row["reason"], "insufficient_factor_coverage")


class DecimalParityTests(unittest.TestCase):
    def test_seeded_decimals_against_the_actual_browser_reweighter(self):
        from random import Random
        import shutil
        import subprocess

        from research.screening import _relative_weights, _weighted_score

        if not shutil.which("node"):
            self.skipTest("requires Node to compare browser scores")
        rng = Random(132)
        cases = []
        for _ in range(4096):
            keys = [str(k) for k in range(1 + rng.randrange(8))]
            raw = [rng.random() for _ in keys]
            weights = {k: x/sum(raw) for k, x in zip(keys, raw)}
            components = {k: dict(percentile=rng.randrange(10001)/100) for k in keys if rng.randrange(3)}
            cases.append([dict(score=1, components=components), weights, rng.choice([.5, .7, .75, .9, 1])])
        js = """
            const fs = require("fs"), vm = require("vm");
            const score = vm.runInNewContext(fs.readFileSync("research/workbench.js","utf8")+";weightedScenario");
            console.log(JSON.stringify(JSON.parse(fs.readFileSync(0,"utf8")).map(x => score(...x))));
        """
        expected = json.loads(subprocess.check_output(["node", "-e", js], input=json.dumps(cases).encode()))
        for (screen, weights, minimum), answer in zip(cases, expected, strict=True):
            self.assertEqual(_weighted_score(screen["components"], _relative_weights(weights), minimum), answer)
