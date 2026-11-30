"""Synthetic-only acceptance for frozen-snapshot strategy comparison."""
from copy import deepcopy
import unittest

from research.quant_reliability import score_snapshot
from research.quant_strategy_comparison import (
    compare_runs, compare_strategies, replay_comparison,
)
from test_quant_reliability import fixture


def pair(n=5):
    snapshot, left = fixture(n)
    right = deepcopy(left)
    right["version"] = "short-v1"
    right["side"] = "short"
    right["factors"]["quality"]["direction"] = "lower"
    return snapshot, left, right


class StrategyComparisonTests(unittest.TestCase):
    def test_exact_common_ranks_and_direction(self):
        snapshot, left, right = pair()
        run = compare_strategies(snapshot, left, right, {"long": 2, "short": 2})
        report = run["comparison"]
        self.assertEqual(report["both_scored"], 5)
        self.assertEqual(report["common_share_of_universe"], "1")
        self.assertEqual(report["scored_set_jaccard"], "1")
        self.assertEqual(report["mean_absolute_common_rank_change"], "12/5")
        self.assertEqual(report["rows"]["1"]["common_rank_change"], 4)
        self.assertEqual(report["rows"]["5"]["common_rank_change"], -4)
        self.assertEqual(run["research_shortlists"]["long"], ["5", "4"])
        self.assertEqual(run["research_shortlists"]["short"], ["1", "2"])
        self.assertEqual(replay_comparison(run), run)

    def test_different_coverage_and_common_set_ranks(self):
        snapshot, left, right = pair(7)
        right["factors"] = {"leverage": deepcopy(right["factors"]["quality"])}
        snapshot["issuers"][0]["factors"]["quality"] = []
        snapshot["issuers"][6]["factors"]["leverage"] = []
        run = compare_strategies(snapshot, left, right)
        report = run["comparison"]
        self.assertEqual((report["left_scored"], report["right_scored"],
                          report["both_scored"]), (6, 6, 5))
        self.assertEqual((report["left_only"], report["right_only"],
                          report["neither_scored"]), (1, 1, 0))
        self.assertEqual(report["scored_set_jaccard"], "5/7")
        self.assertEqual(report["rows"]["1"]["coverage"], "right_only")
        self.assertEqual(report["rows"]["7"]["coverage"], "left_only")
        self.assertIsNone(report["rows"]["1"]["common_rank_change"])
        self.assertEqual(report["rows"]["6"]["left_rank"], 2)
        self.assertEqual(report["rows"]["6"]["left_common_rank"], 1)
        self.assertEqual(report["rows"]["1"]["left_missing"]["quality"],
                         "no_eligible_observation")
        self.assertIsNone(run["research_shortlists"])

    def test_no_scored_members_preserves_undefined_ratios(self):
        snapshot, left, right = pair()
        snapshot["issuers"] = []
        run = compare_strategies(snapshot, left, right, {"long": 1, "short": 1})
        report = run["comparison"]
        self.assertEqual(report["issuer_count"], 0)
        self.assertIsNone(report["common_share_of_universe"])
        self.assertIsNone(report["scored_set_jaccard"])
        self.assertIsNone(report["mean_absolute_common_rank_change"])
        self.assertEqual(run["research_shortlists"]["long_unfilled"], 1)
        snapshot, left, right = pair(4)
        report = compare_strategies(snapshot, left, right)["comparison"]
        self.assertEqual(report["neither_scored"], 4)
        self.assertEqual(report["common_share_of_universe"], "0")
        self.assertIsNone(report["scored_set_jaccard"])

    def test_tied_boundary_is_not_broken_by_identifier(self):
        snapshot, left, right = pair()
        snapshot["issuers"][3]["factors"]["quality"][0]["value"] = 5
        run = compare_strategies(snapshot, left, right, {"long": 1, "short": 1})
        shortlist = run["research_shortlists"]
        self.assertEqual(shortlist["long"], [])
        self.assertEqual(shortlist["long_boundary_ties"], ["4", "5"])
        self.assertEqual(shortlist["long_unfilled"], 1)
        self.assertEqual(shortlist["short"], ["1"])
        self.assertEqual(run["comparison"]["rows"]["4"]["left_common_rank"], 1)
        self.assertEqual(run["comparison"]["rows"]["5"]["left_common_rank"], 1)

    def test_complete_tied_group_can_be_selected(self):
        snapshot, left, right = pair()
        snapshot["issuers"][3]["factors"]["quality"][0]["value"] = 5
        run = compare_strategies(snapshot, left, right, {"long": 2, "short": 1})
        self.assertEqual(run["research_shortlists"]["long"], ["4", "5"])
        self.assertEqual(run["research_shortlists"]["long_boundary_ties"], [])

    def test_conflicting_candidates_abstain_without_backfill(self):
        snapshot, left, right = pair()
        right["factors"]["quality"]["direction"] = "higher"
        run = compare_strategies(snapshot, left, right, {"long": 2, "short": 1})
        shortlist = run["research_shortlists"]
        self.assertEqual(shortlist["conflicts"], ["5"])
        self.assertEqual(shortlist["long"], ["4"])
        self.assertEqual(shortlist["short"], [])
        self.assertEqual(shortlist["long_unfilled"], 1)
        self.assertEqual(shortlist["short_unfilled"], 1)

    def test_reject_snapshot_mismatch_even_when_scores_match(self):
        snapshot, left, right = pair()
        first = score_snapshot(snapshot, left)
        for mutate in (
            lambda s: s.update(universe_version="other"),
            lambda s: s.update(as_of_known="2020-06-01T19:00:00+00:00"),
            lambda s: s["issuers"][0].update(country="CA"),
            lambda s: s["issuers"][0]["factors"]["leverage"][0].update(value=99),
        ):
            changed = deepcopy(snapshot)
            mutate(changed)
            with self.subTest(mutate=mutate), self.assertRaises(ValueError):
                compare_runs(first, score_snapshot(changed, right))

    def test_reject_modified_scoring_or_comparison_results(self):
        snapshot, left, right = pair()
        a, b = score_snapshot(snapshot, left), score_snapshot(snapshot, right)
        a["results"]["1"]["score"] = "99"
        with self.assertRaises(ValueError):
            compare_runs(a, b)
        run = compare_strategies(snapshot, left, right)
        run["comparison"]["both_scored"] = 0
        with self.assertRaises(ValueError):
            replay_comparison(run)

    def test_reject_invalid_limits_or_wrong_sides(self):
        snapshot, left, right = pair()
        for limits in ({"long": 0, "short": 1}, {"long": True, "short": 1},
                       {"long": 1}, {"long": 1, "short": 1.5}):
            with self.subTest(limits=limits), self.assertRaises(ValueError):
                compare_strategies(snapshot, left, right, limits)
        with self.assertRaises(ValueError):
            compare_strategies(snapshot, right, left, {"long": 1, "short": 1})
        self.assertEqual(compare_strategies(snapshot, left, left)["comparison"]
                         ["mean_absolute_common_rank_change"], "0")

    def test_order_independence_and_manifest_snapshot_isolation(self):
        snapshot, left, right = pair()
        run = compare_strategies(snapshot, left, right)
        snapshot["issuers"].reverse()
        self.assertEqual(compare_strategies(snapshot, left, right), run)
        snapshot["issuers"][0]["factors"]["quality"][0]["value"] = 900
        left["version"] = "changed"
        self.assertEqual(replay_comparison(run), run)


if __name__ == "__main__":
    unittest.main()
