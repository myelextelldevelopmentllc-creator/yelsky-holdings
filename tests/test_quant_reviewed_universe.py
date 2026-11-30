"""Independent synthetic peer-universe and review cutoff acceptance."""
from copy import deepcopy
import unittest

from research.quant_reviewed_universe import (
    replay_reviewed_universe, score_reviewed_universe,
)

EARLY = "2020-05-01T12:00:00+00:00"
CUTOFF = "2020-06-01T20:00:00+00:00"
LATE = "2020-06-02T12:00:00+00:00"


def proof(revision, **changes):
    return dict({"revision": revision, "evidence": "synthetic:" + revision,
                 "public_at": EARLY, "known_at": EARLY, "reviewed_at": EARLY,
                 "reviewed": True}, **changes)


def classification(revision="c1", **changes):
    return dict(proof(revision, scheme="synthetic-sector-country-v1",
                      category="operating", sector="industrial", country="US",
                      valid_from="2010-01-01", valid_to=None), **changes)


def factor(i, revision="f1", **changes):
    return dict(proof(revision, method="synthetic-factor-v1", value=i,
                      period_end="2019-12-31"), **changes)


def fixture(n=5):
    snapshot = dict(proof("u1"), as_of="2020-06-01", as_of_public=CUTOFF,
                    as_of_known=CUTOFF, classification_scheme="synthetic-sector-country-v1",
                    universe_version="synthetic-roster-v1", complete_reviewed=True,
                    member_ids=[str(i) for i in range(1, n + 1)],
                    issuers=[{"issuer_id": str(i),
                              "membership": proof("m1", valid_from="2010-01-01", valid_to=None),
                              "classifications": [classification()],
                              "factors": {"quality": [factor(i)]}}
                             for i in range(1, n + 1)])
    strategy = {"version": "synthetic-v1", "side": "long", "min_peers": 5,
                "min_coverage": "1", "scopes": ["sector_country"],
                "winsorize_1_99": False,
                "factors": {"quality": {"weight": "1", "direction": "higher",
                                        "method": "synthetic-factor-v1",
                                        "max_age_days": 540}}}
    return snapshot, strategy


def results(run):
    return run["scoring"]["results"]


class ReviewedUniverseTests(unittest.TestCase):
    def test_baseline_and_replay(self):
        snapshot, strategy = fixture()
        run = score_reviewed_universe(snapshot, strategy)
        self.assertEqual((run["roster_count"], run["classification_count"],
                          run["scored_count"]), (5, 5, 5))
        self.assertEqual(results(run)["1"]["score"], "10")
        self.assertEqual(results(run)["5"]["score"], "90")
        self.assertEqual(replay_reviewed_universe(run), run)
        snapshot["issuers"].reverse()
        snapshot["member_ids"].reverse()
        self.assertEqual(score_reviewed_universe(snapshot, strategy), run)

    def test_delisted_after_decision_remains_in_peer_denominator(self):
        snapshot, strategy = fixture()
        snapshot["issuers"][0]["membership"]["valid_to"] = "2020-06-02"
        run = score_reviewed_universe(snapshot, strategy)
        self.assertEqual(results(run)["1"]["components"]["quality"]["peer_count"], 5)
        self.assertEqual(run["scored_count"], 5)

    def test_roster_mismatch_and_missing_membership_fail_closed(self):
        for mutate in (
            lambda s: s["issuers"].pop(),
            lambda s: s["member_ids"].pop(),
            lambda s: s["member_ids"].append("1"),
            lambda s: s["issuers"].append(deepcopy(s["issuers"][0])),
            lambda s: s["issuers"][0]["membership"].update(valid_from="2020-06-02"),
            lambda s: s["issuers"][0]["membership"].update(valid_to="2020-06-01"),
            lambda s: s["issuers"][0]["membership"].update(reviewed_at=LATE),
            lambda s: s.update(reviewed_at=LATE),
        ):
            snapshot, strategy = fixture()
            mutate(snapshot)
            with self.subTest(mutate=mutate), self.assertRaises(ValueError):
                score_reviewed_universe(snapshot, strategy)

    def test_later_classification_review_does_not_change_past_cohort(self):
        snapshot, strategy = fixture()
        baseline = score_reviewed_universe(snapshot, strategy)
        snapshot["issuers"][0]["classifications"].append(classification(
            "c2", country="CA", public_at="2020-05-20T12:00:00+00:00",
            known_at="2020-05-21T12:00:00+00:00", reviewed_at=LATE))
        run = score_reviewed_universe(snapshot, strategy)
        self.assertEqual(results(run), results(baseline))
        self.assertEqual(run["evidence_audit"]["1"]["classification_revision"], "c1")
        self.assertEqual(run["evidence_audit"]["1"]["classification_rejections"],
                         {"not_reviewed_at_cutoff": 1})
        snapshot.update(as_of="2020-06-03", as_of_known="2020-06-03T12:00:00+00:00")
        later = score_reviewed_universe(snapshot, strategy)
        self.assertEqual(later["evidence_audit"]["1"]["classification_revision"], "c2")
        self.assertEqual(later["scored_count"], 0)
        self.assertEqual(replay_reviewed_universe(run), run)

    def test_ambiguous_classification_is_not_silently_resolved(self):
        snapshot, strategy = fixture(6)
        snapshot["issuers"][0]["classifications"].append(classification("competing", country="CA"))
        run = score_reviewed_universe(snapshot, strategy)
        self.assertEqual(run["roster_count"], 6)
        self.assertEqual(run["classification_count"], 5)
        self.assertEqual(run["scored_count"], 5)
        self.assertEqual(run["evidence_audit"]["1"]["classification_reason"],
                         "ambiguous_classification")
        self.assertIsNone(results(run)["1"]["score"])
        self.assertEqual(results(run)["2"]["components"]["quality"]["peer_count"], 5)

    def test_scheme_and_effective_interval_are_independent(self):
        snapshot, strategy = fixture(6)
        snapshot["issuers"][0]["classifications"] = [
            classification("wrong", scheme="other"),
            classification("future", valid_from="2020-06-02"),
            classification("expired", valid_to="2020-06-01"),
        ]
        run = score_reviewed_universe(snapshot, strategy)
        audit = run["evidence_audit"]["1"]
        self.assertEqual(audit["classification_reason"], "no_eligible_classification")
        self.assertEqual(audit["classification_rejections"],
                         {"scheme_mismatch": 1, "outside_classification_interval": 2})
        self.assertEqual(run["scored_count"], 5)

    def test_unknown_country_not_in_country_cohort(self):
        snapshot, strategy = fixture(6)
        snapshot["issuers"][0]["classifications"][0]["country"] = None
        run = score_reviewed_universe(snapshot, strategy)
        self.assertIsNone(results(run)["1"]["score"])
        self.assertEqual(results(run)["1"]["missing"]["quality"], "insufficient_valid_peers")
        self.assertEqual(results(run)["2"]["components"]["quality"]["peer_count"], 5)
        strategy["scopes"].append("sector")
        run = score_reviewed_universe(snapshot, strategy)
        self.assertEqual(results(run)["1"]["components"]["quality"]["cohort"], "sector")
        self.assertEqual(results(run)["1"]["components"]["quality"]["peer_count"], 6)

    def test_delayed_factor_review_and_public_cutoff(self):
        snapshot, strategy = fixture()
        row = snapshot["issuers"][0]
        row["factors"]["quality"].extend([
            factor(100, "review-late", public_at="2020-05-20T12:00:00+00:00",
                   known_at="2020-05-21T12:00:00+00:00", reviewed_at=LATE),
            factor(101, "public-late", public_at=LATE, known_at=LATE, reviewed_at=LATE),
            factor(102, "unreviewed", reviewed=False, reviewed_at=None),
        ])
        run = score_reviewed_universe(snapshot, strategy)
        self.assertEqual(results(run)["1"]["score"], "10")
        self.assertEqual(run["evidence_audit"]["1"]["factor_rejections"]["quality"],
                         {"not_reviewed_at_cutoff": 1, "not_public_at_cutoff": 1, "unreviewed": 1})
        snapshot.update(as_of="2020-06-03", as_of_known="2020-06-03T12:00:00+00:00")
        later = score_reviewed_universe(snapshot, strategy)
        self.assertEqual(results(later)["1"]["score"], "90")
        self.assertEqual(results(later)["1"]["components"]["quality"]["revision"], "review-late")

    def test_exact_offset_boundary_and_bad_chronology(self):
        snapshot, strategy = fixture(6)
        row = snapshot["issuers"][0]
        row["classifications"][0]["reviewed_at"] = "2020-06-01T15:00:00-05:00"
        self.assertEqual(score_reviewed_universe(snapshot, strategy)["scored_count"], 6)
        row["classifications"][0]["reviewed_at"] = "2020-06-01T15:00:00.000001-05:00"
        self.assertEqual(score_reviewed_universe(snapshot, strategy)["scored_count"], 5)
        row["classifications"][0]["reviewed_at"] = "2020-04-30T12:00:00+00:00"
        with self.assertRaises(ValueError):
            score_reviewed_universe(snapshot, strategy)

    def test_duplicate_revision_and_tampered_run(self):
        snapshot, strategy = fixture()
        run = score_reviewed_universe(snapshot, strategy)
        run["evidence_audit"]["1"]["membership_revision"] = "modified"
        with self.assertRaises(ValueError):
            replay_reviewed_universe(run)
        snapshot["issuers"][0]["factors"]["quality"].append(factor(99))
        with self.assertRaises(ValueError):
            score_reviewed_universe(snapshot, strategy)


if __name__ == "__main__":
    unittest.main()
