"""Hand-calculated controls for paired simulation paths and chronological splits."""
from datetime import date, timedelta
from math import sqrt
import unittest

from research.quant_studies import risk, walk_forward


def path(returns, *, interval=1):
    return [dict(date=str(date(2026, 1, 1) + timedelta(days=i * interval)),
                 net_return=r, benchmark_return=r / 2, gross_exposure=.75,
                 net_exposure=.25) for i, r in enumerate(returns)]


class RiskTests(unittest.TestCase):
    def test_initial_bear_market_and_first_recovery_match_portfolio_fixture(self):
        # Same 30 sessions as test_portfolio_risk.cjs in decimal units.
        result = risk(path([-.10, -.05, .20] + [0] * 27))
        self.assertAlmostEqual(result["total_return"], .026)
        self.assertAlmostEqual(result["benchmark_total_return"], .018875)
        self.assertAlmostEqual(result["active_total_return"], .007125)
        self.assertAlmostEqual(result["max_drawdown"], .145)
        self.assertIsNone(result["peak_date"])  # Opening wealth predates the first observation.
        self.assertEqual(result["trough_date"], "2026-01-02")
        self.assertEqual(result["recovery_date"], "2026-01-03")
        self.assertEqual(result["mean_gross_exposure"], .75)
        self.assertEqual(result["mean_net_exposure"], .25)
        daily = sqrt((.0525 - .05**2 / 30) / 29)
        downside = sqrt(.0125 / 30)
        self.assertAlmostEqual(result["annualized_volatility"], daily * sqrt(252))
        self.assertAlmostEqual(result["annualized_downside"], downside * sqrt(252))
        self.assertAlmostEqual(result["sharpe"], .05 / 30 * sqrt(252) / daily)
        self.assertAlmostEqual(result["sortino"], .05 / 30 * sqrt(252) / downside)
        self.assertAlmostEqual(result["tracking_error"], daily * sqrt(252) / 2)
        self.assertAlmostEqual(result["information_ratio"], .05 / 30 * sqrt(252) / daily)
        self.assertAlmostEqual(result["beta"], 2)
        self.assertAlmostEqual(result["correlation"], 1)
        var95, var99 = result["tails"]
        self.assertAlmostEqual(var95["value"], .05)
        self.assertAlmostEqual(var95["es"], .125 / 1.5)
        self.assertAlmostEqual(var99["es"], .10)

    def test_new_deeper_trough_does_not_inherit_recovery(self):
        result = risk(path([-.2, .25, .5, -.3, -.5, .5]))
        self.assertAlmostEqual(result["max_drawdown"], .65)
        self.assertEqual(result["peak_date"], "2026-01-03")
        self.assertEqual(result["trough_date"], "2026-01-05")
        self.assertIsNone(result["recovery_date"])
        loss = risk(path([.5, -1]))
        self.assertEqual(loss["max_drawdown"], 1)
        self.assertEqual(loss["total_return"], -1)

    def test_flat_and_gain_only_paths_have_no_artificial_ratios(self):
        flat = risk(path([0] * 30))
        self.assertEqual(flat["max_drawdown"], 0)
        self.assertIsNone(flat["trough_date"])
        self.assertEqual(flat["tracking_error"], 0)
        for key in ("beta", "sharpe", "sortino", "information_ratio", "correlation"):
            self.assertIsNone(flat[key])
        gains = risk(path([.01] * 100))
        self.assertAlmostEqual(gains["tails"][0]["es"], -.01)
        self.assertIsNone(gains["sharpe"])

    def test_sparse_or_short_paths_keep_observed_losses_without_daily_estimates(self):
        single_gap = path([-.25] + [0] * 29)
        single_gap[-1]["date"] = "2026-02-03"  # Five calendar days after Jan 29.
        for rows, sparse in ((single_gap, True), (path([-.25] + [0] * 29, interval=3), True),
                             (path([-.25] + [0] * 28), False)):
            result = risk(rows)
            self.assertIs(result["sparse"], sparse)
            self.assertEqual(result["max_drawdown"], .25)
            self.assertEqual(result["tails"], [])
            for key in ("annualized_volatility", "sharpe", "sortino", "tracking_error"):
                self.assertIsNone(result[key])
        single_gap[-1]["date"] = "2026-02-02"
        self.assertFalse(risk(single_gap)["sparse"])

    def test_large_gap_survives_if_finite_even_above_portfolio_editor_limit(self):
        result = risk(path([150] + [0] * 29))
        self.assertEqual(result["total_return"], 150)
        self.assertAlmostEqual(result["beta"], 2)

    def test_extreme_inputs_fail_instead_of_exporting_infinity(self):
        for field, value in (("net_return", 1e308), ("benchmark_return", 1e170),
                             ("gross_exposure", 10**460)):
            rows = path([0] * 30)
            rows[-1][field] = value
            with self.subTest(field), self.assertRaises(ValueError):
                risk(rows)
        with self.assertRaises(ValueError):
            risk(path([10] * 300))

    def test_invalid_wealth_clocks_and_exposures_cannot_produce_estimates(self):
        for change in (dict(date="2026-01-02"), dict(date="2026-02-30"), dict(net_return=True),
                       dict(benchmark_return=None), dict(gross_exposure=float("inf")),
                       dict(net_return=float("nan")), dict(net_exposure=-.80),
                       dict(net_return=-1), dict(benchmark_return=-1.01)):
            rows = path([.1, .2])
            rows[0].update(change)
            with self.subTest(change), self.assertRaises(ValueError):
                risk(rows)


class StudyTests(unittest.TestCase):
    parameters = dict(train=2, embargo=1, test=2, holdout=2)

    def test_compounding_embargo_expansion_and_terminal_holdout(self):
        trials = {"A": path([.5, -.4, .9, .2, 0, -.5, 0, .1, -.6, 0]),
                  "B": path([0, 0, -.8, -.3, 0, 0, 0, 0, 1, 0])}
        result = walk_forward(trials, **self.parameters)
        folds = result["folds"]
        self.assertEqual([(f["train_end"], f["test_start"], f["test_end"],
                           f["selected"], f["holdout"]) for f in folds], [
            ("2026-01-02", "2026-01-04", "2026-01-05", "B", False),
            ("2026-01-04", "2026-01-06", "2026-01-07", "A", False),
            ("2026-01-06", "2026-01-08", "2026-01-08", "A", False),
            ("2026-01-07", "2026-01-09", "2026-01-10", "A", True)])
        self.assertAlmostEqual(folds[0]["train_scores"]["A"], -.1)
        self.assertAlmostEqual(folds[0]["test_scores"]["B"], -.3)
        self.assertAlmostEqual(folds[0]["oos_minus_train_per_session"], sqrt(.7) - 1)
        self.assertAlmostEqual(folds[1]["train_scores"]["A"], 1.052)
        self.assertAlmostEqual(folds[-1]["test_scores"]["A"], -.6)
        self.assertAlmostEqual(folds[-1]["test_scores"]["B"], 1)
        self.assertTrue(folds[-1]["positive_train_negative_test"])
        self.assertFalse(folds[0]["positive_train_negative_test"])
        self.assertEqual(folds[-1]["oos_rank"], 2)
        self.assertEqual(result["trial_count"], 2)

    def test_holdout_shock_cannot_rerank_or_rewrite_prior_results(self):
        trials = {"Z": path([0] * 9), "A": path([0] * 9)}
        original = walk_forward(trials, **self.parameters)
        trials["Z"][-2]["net_return"] = 9
        revised = walk_forward(trials, **self.parameters)
        self.assertEqual(original["folds"][:-1], revised["folds"][:-1])
        self.assertEqual(original["folds"][-1]["oos_rank"], 1)
        self.assertEqual(revised["folds"][-1]["oos_rank"], 2)
        self.assertEqual(revised["folds"][-1]["selected"], "A")
        self.assertEqual(revised["folds"][-1]["test_scores"]["Z"], 9)

    def test_incomplete_trials_or_splits_fail_instead_of_trimming_bad_sessions(self):
        rows = path([0] * 8)
        for trials in ({}, {"A": rows[:6]}, {"A": rows, "B": rows[:-1]},
                       {"A": rows, "B": path([0] * 8, interval=2)}):
            with self.assertRaises(ValueError):
                walk_forward(trials, **self.parameters)
        for change in (dict(train=True), dict(test=0), dict(holdout=-1), dict(embargo=0)):
            with self.assertRaises(ValueError):
                walk_forward({"A": rows}, **(self.parameters | change))
