"""Regression acceptance for revision-first classification interval resolution."""
from copy import deepcopy
import unittest

from research.quant_reviewed_universe import (
    METHOD, REVISION_METHOD, replay_reviewed_universe, score_reviewed_universe,
)
from test_quant_reviewed_universe import classification, fixture, results, LATE


def v2_fixture(n=6):
    snapshot, strategy = fixture(n)
    for row in snapshot["issuers"]:
        row["classifications"][0]["classification_id"] = "interval-a"
    return snapshot, strategy


def correction(**changes):
    row = classification("c2", classification_id="interval-a",
                         public_at="2020-05-20T12:00:00+00:00",
                         known_at="2020-05-21T12:00:00+00:00",
                         reviewed_at="2020-05-22T12:00:00+00:00")
    row.update(changes)
    return row


def run_v2(snapshot, strategy):
    return score_reviewed_universe(snapshot, strategy, method=REVISION_METHOD)


class ClassificationRevisionTests(unittest.TestCase):
    def test_closed_interval_does_not_resurrect_prior_open_revision(self):
        snapshot, strategy = v2_fixture()
        snapshot["issuers"][0]["classifications"].append(
            correction(valid_to="2020-06-01"))
        legacy = score_reviewed_universe(snapshot, strategy)
        self.assertEqual(legacy["scored_count"], 6)  # reproduces original defect
        corrected = run_v2(snapshot, strategy)
        self.assertEqual(corrected["roster_count"], 6)
        self.assertEqual(corrected["scored_count"], 5)
        audit = corrected["evidence_audit"]["1"]
        self.assertEqual(audit["classification_reason"], "no_eligible_classification")
        self.assertEqual(audit["classification_rejections"], {
            "superseded_classification_revision": 1, "outside_classification_interval": 1})
        self.assertIsNone(results(corrected)["1"]["score"])
        self.assertEqual(results(corrected)["2"]["components"]["quality"]["peer_count"], 5)

    def test_late_review_does_not_rewrite_earlier_decision(self):
        snapshot, strategy = v2_fixture()
        baseline = run_v2(snapshot, strategy)
        snapshot["issuers"][0]["classifications"].append(
            correction(valid_to="2020-06-01", reviewed_at=LATE))
        before = run_v2(snapshot, strategy)
        self.assertEqual(results(before), results(baseline))
        self.assertEqual(before["evidence_audit"]["1"]["classification_revision"], "c1")
        snapshot.update(as_of="2020-06-03", as_of_known="2020-06-03T12:00:00+00:00")
        after = run_v2(snapshot, strategy)
        self.assertEqual(after["scored_count"], 5)
        self.assertEqual(replay_reviewed_universe(before), before)

    def test_amended_start_date_is_also_revision_first(self):
        snapshot, strategy = v2_fixture()
        snapshot["issuers"][0]["classifications"].append(
            correction(valid_from="2020-06-02"))
        self.assertEqual(run_v2(snapshot, strategy)["scored_count"], 5)

    def test_adjacent_replacement_interval_and_half_open_boundary(self):
        snapshot, strategy = v2_fixture()
        snapshot["issuers"][0]["classifications"].extend([
            correction(valid_to="2020-06-01"),
            correction(revision="new", classification_id="interval-b", valid_from="2020-06-01",
                       country="CA"),
        ])
        run = run_v2(snapshot, strategy)
        audit = run["evidence_audit"]["1"]
        self.assertEqual(audit["classification_id"], "interval-b")
        self.assertEqual(audit["classification_revision"], "new")
        self.assertEqual(run["classification_count"], 6)
        self.assertEqual(run["scored_count"], 5)

    def test_overlapping_distinct_intervals_are_not_resolved_by_release(self):
        snapshot, strategy = v2_fixture()
        snapshot["issuers"][0]["classifications"].append(
            correction(classification_id="interval-b", country="CA"))
        run = run_v2(snapshot, strategy)
        self.assertEqual(run["evidence_audit"]["1"]["classification_reason"],
                         "overlapping_classification_intervals")
        self.assertEqual(run["scored_count"], 5)

    def test_equally_timed_revision_dispute_is_not_resolved_by_active_status(self):
        snapshot, strategy = v2_fixture()
        snapshot["issuers"][0]["classifications"].extend([
            correction(valid_to="2020-06-01"),
            correction(revision="c3", country="CA"),
        ])
        run = run_v2(snapshot, strategy)
        self.assertEqual(run["evidence_audit"]["1"]["classification_reason"],
                         "ambiguous_classification_revision")
        self.assertEqual(run["scored_count"], 5)

    def test_other_scheme_does_not_supersede_selected_scheme(self):
        snapshot, strategy = v2_fixture()
        snapshot["issuers"][0]["classifications"].append(
            correction(scheme="another", valid_to="2020-06-01"))
        run = run_v2(snapshot, strategy)
        self.assertEqual(run["scored_count"], 6)
        self.assertEqual(run["evidence_audit"]["1"]["classification_revision"], "c1")

    def test_explicit_lineage_and_supported_method_required(self):
        snapshot, strategy = v2_fixture()
        del snapshot["issuers"][0]["classifications"][0]["classification_id"]
        with self.assertRaises(ValueError):
            run_v2(snapshot, strategy)
        with self.assertRaises(ValueError):
            score_reviewed_universe(snapshot, strategy, method="unknown")

    def test_reviewed_revocation_withdraws_lineage_without_resurrection(self):
        snapshot, strategy = v2_fixture()
        snapshot["issuers"][0]["classifications"].append(correction(status="revoked"))
        run = run_v2(snapshot, strategy)
        self.assertEqual(run["roster_count"], 6)
        self.assertEqual(run["scored_count"], 5)
        self.assertEqual(run["evidence_audit"]["1"]["classification_reason"],
                         "classification_revoked")
        self.assertEqual(run["evidence_audit"]["1"]["classification_rejections"],
                         {"superseded_classification_revision": 1,
                          "revoked_classification_lineage": 1})
        self.assertEqual(results(run)["2"]["components"]["quality"]["peer_count"], 5)
        self.assertEqual(replay_reviewed_universe(run), run)

    def test_late_revocation_review_preserves_prior_decision(self):
        snapshot, strategy = v2_fixture()
        baseline = run_v2(snapshot, strategy)
        snapshot["issuers"][0]["classifications"].append(
            correction(status="revoked", reviewed_at=LATE))
        before = run_v2(snapshot, strategy)
        self.assertEqual(results(before), results(baseline))
        snapshot.update(as_of="2020-06-03", as_of_known="2020-06-03T12:00:00+00:00")
        after = run_v2(snapshot, strategy)
        self.assertEqual(after["evidence_audit"]["1"]["classification_reason"],
                         "classification_revoked")
        self.assertEqual(after["scored_count"], 5)
        self.assertEqual(replay_reviewed_universe(before), before)

    def test_revocation_scoped_to_lineage_and_explicit_reinstatement(self):
        snapshot, strategy = v2_fixture()
        records = snapshot["issuers"][0]["classifications"]
        records.append(correction(status="revoked"))
        replacement = correction(revision="new-lineage", classification_id="interval-b")
        records.append(replacement)
        run = run_v2(snapshot, strategy)
        self.assertEqual(run["scored_count"], 6)
        self.assertEqual(run["evidence_audit"]["1"]["classification_id"], "interval-b")
        records.pop()
        records.append(correction(revision="reinstated", status="active",
                                  public_at="2020-05-25T12:00:00+00:00",
                                  known_at="2020-05-26T12:00:00+00:00",
                                  reviewed_at="2020-05-27T12:00:00+00:00"))
        run = run_v2(snapshot, strategy)
        self.assertEqual(run["scored_count"], 6)
        self.assertEqual(run["evidence_audit"]["1"]["classification_revision"], "reinstated")

    def test_revocation_conflict_and_invalid_status_fail_closed(self):
        snapshot, strategy = v2_fixture()
        records = snapshot["issuers"][0]["classifications"]
        records.extend([correction(status="revoked"), correction(revision="competing")])
        run = run_v2(snapshot, strategy)
        self.assertEqual(run["evidence_audit"]["1"]["classification_reason"],
                         "ambiguous_classification_revision")
        records[-1]["status"] = "unknown"
        with self.assertRaises(ValueError):
            run_v2(snapshot, strategy)

    def test_legacy_replay_and_v2_permutation_stability(self):
        snapshot, strategy = fixture()
        legacy = score_reviewed_universe(snapshot, strategy)
        self.assertEqual(legacy["manifest"]["method"], METHOD)
        self.assertEqual(replay_reviewed_universe(legacy), legacy)
        snapshot, strategy = v2_fixture()
        snapshot["issuers"][0]["classifications"].append(correction(valid_to="2020-06-01"))
        original = run_v2(snapshot, strategy)
        snapshot["issuers"].reverse()
        snapshot["member_ids"].reverse()
        for row in snapshot["issuers"]:
            row["classifications"].reverse()
        self.assertEqual(run_v2(snapshot, strategy), original)
        self.assertEqual(replay_reviewed_universe(original), original)
        modified = deepcopy(original)
        modified["evidence_audit"]["1"]["classification_reason"] = "changed"
        with self.assertRaises(ValueError):
            replay_reviewed_universe(modified)


if __name__ == "__main__":
    unittest.main()
