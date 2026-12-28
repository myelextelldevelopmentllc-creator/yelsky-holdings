"""Chronological experiments, net rebalancing and Portfolio Risk interchange."""
from copy import deepcopy
import json
import unittest

from research import quant_scenarios as studies


class ResearchRuns(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.experiment = studies.scenario()
        cls.report = studies.run_study(**cls.experiment)

    def test_all_prespecified_paths_including_delisted_issuer_and_bear_market(self):
        run = self.report
        self.assertEqual(set(run["trials"]), {"quality", "reverse", "momentum", "blend"})
        self.assertEqual(run["selection"]["trial_count"], 4)
        for trial in run["trials"].values():
            self.assertEqual(trial["risk"]["sessions"], 96)
            self.assertGreater(trial["risk"]["max_drawdown"], .10)
        self.assertLess(run["trials"]["quality"]["risk"]["total_return"], 0)
        self.assertTrue(any("L5" in r["settlements"] for r in run["trials"]["quality"]["sessions"]))
        rows = run["sessions"]
        self.assertEqual(len(rows), 63)  # 96 less 32 training and 1 embargo
        self.assertEqual(run["holdout_risk"]["sessions"], 30)
        self.assertTrue(all(row["date"] > run["selection"]["folds"][0]["train_end"] for row in rows))
        self.assertEqual(run["risk"]["start"], rows[0]["date"])

    def test_fold_changes_pay_real_turnover_and_never_inherit_trial_positions(self):
        rows = self.report["sessions"]
        self.assertAlmostEqual(rows[0]["turnover"], .8)
        self.assertAlmostEqual(rows[0]["fees"], 8)  # 10,000 * 80% * 10 bp
        self.assertAlmostEqual(rows[0]["slippage"], 4)
        for i, row in enumerate(rows[1:], 1):
            if row["candidate"] != rows[i-1]["candidate"]:
                self.assertGreater(row["turnover"], .5)
                break
        else:
            self.fail("exercise a switch across disjoint targets")

    def test_shock_to_final_mark_cannot_select_a_different_policy(self):
        changed = deepcopy(self.experiment)
        bars = changed["history"]["bars"]
        for name, price in bars[max(bars)].items():
            if name != "index":
                price["close"] = "1"
        stressed = studies.run_study(**changed)
        self.assertEqual(stressed["sessions"][:-1], self.report["sessions"][:-1])
        self.assertEqual(stressed["decisions"], self.report["decisions"])
        self.assertLess(stressed["holdout_risk"]["total_return"], -.5)
        self.assertNotEqual(stressed["run_id"], self.report["run_id"])

    def test_unequal_friction_and_missing_decision_are_not_comparable(self):
        for mode in ("friction", "gap"):
            experiment = deepcopy(self.experiment)
            if mode == "friction":
                experiment["policies"]["quality"]["fee_bps"] = 0
            else:
                del experiment["history"]["snapshots"][-3]
            with self.subTest(mode=mode), self.assertRaises(ValueError):
                studies.run_study(**experiment)

    def test_rebuild_after_json_roundtrip_and_reject_edited_results(self):
        loaded = json.loads(json.dumps(self.report, allow_nan=False))
        self.assertEqual(studies.replay_study(loaded), self.report)
        loaded["selection"]["folds"][-1]["train_scores"]["quality"] = False
        with self.assertRaises(ValueError):
            studies.replay_study(loaded)

    def test_portfolio_csv_is_percent_points_and_terminal_losses_are_not_clipped(self):
        rows = self.report["sessions"]
        lines = studies.portfolio_csv(rows).splitlines()
        self.assertEqual(lines[0], "date,return_pct,benchmark_pct")
        self.assertEqual(len(lines), len(rows) + 1)
        for line, row in zip(lines[1:], rows):
            day, actual, paired = line.split(",")
            self.assertEqual(day, row["date"])
            self.assertAlmostEqual(float(actual), row["net_return"] * 100)
            self.assertAlmostEqual(float(paired), row["benchmark_return"] * 100)
            self.assertNotIn("e", line.lower())
        with self.assertRaises(ValueError):
            studies.portfolio_csv(rows[:29])
        with self.assertRaises(ValueError):
            studies.portfolio_csv([*rows[:-1], dict(rows[-1], net_return=-1)])

    def test_cli_can_replay_saved_research_instead_of_resampling(self):
        from pathlib import Path
        import subprocess
        import sys
        import tempfile

        with tempfile.TemporaryDirectory() as folder:
            saved = Path(folder) / "audit.json"
            saved.write_text(json.dumps(self.report))
            cmd = [sys.executable, "-m", "research.quant_scenarios", "--replay", str(saved)]
            result = subprocess.run(cmd, text=True, capture_output=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(json.loads(result.stdout)["risk"], self.report["risk"])
            changed = deepcopy(self.report)
            changed["sessions"][0]["net_return"] = 1
            saved.write_text(json.dumps(changed))
            self.assertNotEqual(subprocess.run(cmd, capture_output=True).returncode, 0)
