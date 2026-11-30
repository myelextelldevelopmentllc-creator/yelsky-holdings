"""Synthetic, offline acceptance for existing QUANT-019 through QUANT-024."""
from copy import deepcopy
from fractions import Fraction
import unittest

from research.quant_reliability import replay, score_snapshot


EARLY = "2020-05-01T12:00:00+00:00"
CUTOFF = "2020-06-01T20:00:00+00:00"
LATE = "2020-06-02T12:00:00+00:00"


def observation(value, revision="v1", **changes):
    return dict({"value": value, "revision": revision, "method": "synthetic-v1",
                 "period_end": "2019-12-31", "public_at": EARLY, "known_at": EARLY,
                 "evidence": "synthetic observation"}, **changes)


def issuer(i, **changes):
    return dict({"issuer_id": str(i), "category": "operating", "sector": "A",
                 "country": "US", "valid_from": "2010-01-01", "valid_to": None,
                 "public_at": EARLY, "known_at": EARLY,
                 "evidence": "synthetic membership",
                 "factors": {"quality": [observation(i)],
                             "leverage": [observation(i)]}}, **changes)


def fixture(n=5):
    snapshot = {"as_of": "2020-06-01", "as_of_public": CUTOFF, "as_of_known": CUTOFF,
                "universe_version": "synthetic-universe-v1", "complete_reviewed": True,
                "public_at": EARLY, "known_at": EARLY, "evidence": "synthetic universe",
                "issuers": [issuer(i) for i in range(1, n + 1)]}
    strategy = {"version": "test-v1", "side": "long", "min_peers": 5,
                "min_coverage": "1", "scopes": ["sector_country"],
                "winsorize_1_99": False,
                "factors": {"quality": {"weight": "1", "direction": "higher",
                                        "method": "synthetic-v1", "max_age_days": 540}}}
    return snapshot, strategy


class QuantReliabilityTests(unittest.TestCase):
    def test_midrank_and_adverse_direction(self):
        snapshot, strategy = fixture()
        results = score_snapshot(snapshot, strategy)["results"]
        self.assertEqual([results[str(i)]["score"] for i in range(1, 6)],
                         ["10", "30", "50", "70", "90"])
        self.assertEqual(results["5"]["rank"], 1)
        strategy["side"] = "short"
        strategy["factors"]["quality"]["direction"] = "lower"
        short = score_snapshot(snapshot, strategy)["results"]
        self.assertEqual(short["1"]["rank"], 1)
        self.assertEqual(short["1"]["score"], "90")

    def test_equal_scores_share_rank_and_permutation_replays(self):
        snapshot, strategy = fixture()
        snapshot["issuers"][0]["factors"]["quality"][0]["value"] = 2
        run = score_snapshot(snapshot, strategy)
        self.assertEqual(run["results"]["1"]["score"], "20")
        self.assertEqual(run["results"]["1"]["rank"], 4)
        self.assertEqual(run["results"]["2"]["rank"], 4)
        snapshot["issuers"].reverse()
        self.assertEqual(score_snapshot(snapshot, strategy), run)
        self.assertEqual(replay(run), run)

    def test_historical_membership_half_open_and_no_survivor_filter(self):
        snapshot, strategy = fixture()
        # Active on the decision date, subsequently delisted: stays in peers.
        snapshot["issuers"][0]["valid_to"] = "2020-06-03"
        snapshot["issuers"].extend([
            issuer(6, valid_from="2020-06-02"),
            issuer(7, valid_to="2020-06-01"),
            issuer(8, known_at=LATE),
            issuer(9, category="bank_or_broker"),
            issuer(10, category="insurer"),
        ])
        results = score_snapshot(snapshot, strategy)["results"]
        self.assertEqual(results["1"]["components"]["quality"]["peer_count"], 5)
        self.assertEqual(results["6"]["reason"], "outside_membership_interval")
        self.assertEqual(results["7"]["reason"], "outside_membership_interval")
        self.assertEqual(results["8"]["reason"], "membership_not_known_at_cutoff")
        for i in (9, 10):
            self.assertEqual(results[str(i)]["reason"], "unsupported_business_category")

    def test_independent_public_known_and_period_cutoffs(self):
        snapshot, strategy = fixture()
        records = snapshot["issuers"][0]["factors"]["quality"]
        records.extend([
            observation(900, "late-public", public_at=LATE),
            observation(901, "late-known", known_at=LATE),
            observation(902, "future-period", period_end="2020-06-02"),
            observation(903, "future-method", method="synthetic-v2", public_at=LATE),
        ])
        run = score_snapshot(snapshot, strategy)
        self.assertEqual(run["results"]["1"]["components"]["quality"]["revision"], "v1")
        records.append(observation(20, "reviewed-restatement",
                                   public_at="2020-05-20T12:00:00+00:00"))
        changed = score_snapshot(snapshot, strategy)
        self.assertEqual(changed["results"]["1"]["score"], "90")
        self.assertNotEqual(changed["run_id"], run["run_id"])
        self.assertEqual(replay(run), run)

    def test_factor_specific_fallback_and_missing_coverage(self):
        snapshot, strategy = fixture(6)
        snapshot["issuers"][-1]["country"] = "CA"
        snapshot["issuers"][0]["factors"]["leverage"] = []
        strategy["scopes"] = ["sector_country", "sector"]
        strategy["min_coverage"] = "0.6"
        strategy["factors"]["quality"]["weight"] = "0.6"
        strategy["factors"]["leverage"] = {"weight": "0.4", "direction": "lower",
                                           "method": "synthetic-v1", "max_age_days": 540}
        results = score_snapshot(snapshot, strategy)["results"]
        self.assertEqual(results["2"]["components"]["quality"]["cohort"], "sector_country")
        self.assertEqual(results["2"]["components"]["leverage"]["cohort"], "sector")
        self.assertEqual(results["1"]["covered_weight"], "3/5")
        self.assertEqual(results["1"]["score"], "10")
        self.assertEqual(results["1"]["missing"]["leverage"], "no_eligible_observation")
        strategy["min_coverage"] = "0.61"
        self.assertIsNone(score_snapshot(snapshot, strategy)["results"]["1"]["score"])

    def test_no_implicit_global_fallback(self):
        snapshot, strategy = fixture()
        snapshot["issuers"][0]["country"] = None
        results = score_snapshot(snapshot, strategy)["results"]
        self.assertTrue(all(row["score"] is None for row in results.values()))
        strategy["scopes"] = ["country", "category"]
        results = score_snapshot(snapshot, strategy)["results"]
        self.assertEqual(results["1"]["components"]["quality"]["cohort"], "category")

    def test_missing_zero_stale_ambiguous_and_method(self):
        snapshot, strategy = fixture(10)
        factors = [row["factors"]["quality"] for row in snapshot["issuers"]]
        factors[0][0]["value"] = 0
        factors[1][0]["value"] = None
        factors[2][0]["period_end"] = "2010-01-01"
        factors[3].append(observation(44, "competing"))
        factors[4][0]["method"] = "different"
        results = score_snapshot(snapshot, strategy)["results"]
        self.assertEqual(results["1"]["components"]["quality"]["value"], "0")
        self.assertEqual(results["1"]["components"]["quality"]["peer_count"], 6)
        for i, reason in enumerate(("missing_value", "stale_observation",
                                    "ambiguous_revision", "method_mismatch"), 2):
            self.assertEqual(results[str(i)]["missing"]["quality"], reason)
            self.assertIsNone(results[str(i)]["score"])

    def test_winsorization_experiment_changes_tail_ties(self):
        snapshot, strategy = fixture(105)
        raw = score_snapshot(snapshot, strategy)
        strategy["winsorize_1_99"] = True
        clipped = score_snapshot(snapshot, strategy)
        a = clipped["results"]["1"]["components"]["quality"]
        b = clipped["results"]["2"]["components"]["quality"]
        self.assertEqual(a["percentile"], b["percentile"])
        self.assertNotEqual(a["percentile"], raw["results"]["1"]["score"])
        self.assertEqual(a["clip_bounds"], ["51/25", "2599/25"])
        self.assertEqual(replay(clipped), clipped)

    def test_reject_unreviewed_universe_duplicate_ids_and_invalid_weights(self):
        for mutate in (
            lambda s, t: s.update(complete_reviewed=False),
            lambda s, t: s["issuers"].append(deepcopy(s["issuers"][0])),
            lambda s, t: t.update(min_peers=4),
            lambda s, t: t["factors"]["quality"].update(weight="0.99"),
            lambda s, t: t["factors"]["quality"].update(weight=True),
            lambda s, t: s.update(as_of_public="2020-06-01T20:00:00"),
            lambda s, t: s.update(as_of_public="2020-06-01T23:00:00-02:00"),
            lambda s, t: s["issuers"][0]["factors"]["quality"][0].update(value=1.5),
        ):
            snapshot, strategy = fixture()
            mutate(snapshot, strategy)
            with self.subTest(mutate=mutate), self.assertRaises(ValueError):
                score_snapshot(snapshot, strategy)

    def test_manifest_and_result_tampering(self):
        snapshot, strategy = fixture()
        run = score_snapshot(snapshot, strategy)
        edited = deepcopy(run)
        edited["manifest"]["strategy"]["version"] = "tampered"
        with self.assertRaises(ValueError):
            replay(edited)
        edited = deepcopy(run)
        edited["results"]["1"]["score"] = "99"
        with self.assertRaises(ValueError):
            replay(edited)
        snapshot["issuers"][0]["factors"]["quality"][0]["value"] = 99
        self.assertEqual(replay(run), run)


if __name__ == "__main__":
    unittest.main()
