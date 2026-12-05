"""Synthetic-only lifecycle acceptance; dates are not actual NASA facts."""
import unittest
from datetime import datetime, timezone
from dataclasses import replace
from types import SimpleNamespace

from research.atlas_sensor_lifecycle_prep import (
    Product, Notice, Observation, ReplacementReview, snapshot, replacement_review_status,
)


def day(n):
    return datetime(2026, 12, n, tzinfo=timezone.utc)


class SensorLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.old = Product("fixture mission", "Terra (synthetic)", "MODIS", "fixture-v1", "fixture-fire")
        self.new = Product("fixture mission", "successor (synthetic)", "VIIRS", "fixture-v2", "fixture-fire")
        self.announcement = Notice(self.old, 1, "notice-1", day(1), day(2), announced_end=day(5))
        self.retirement = Notice(self.old, 2, "notice-2", day(6), day(8),
                                 announced_end=day(5), observed_end=day(5))
        self.obs = Observation(self.old, "obs-1", day(4), day(5), day(6))

    def state(self, public, known, notices=None, observations=None):
        return snapshot(self.old,
                        (self.announcement, self.retirement) if notices is None else notices,
                        (self.obs,) if observations is None else observations,
                        as_of_public=day(public), as_of_known=day(known))

    def test_independent_cutoffs(self):
        self.assertEqual(self.state(1, 1).status, "unknown")
        self.assertEqual(self.state(1, 9).status, "retirement_announced")
        self.assertEqual(self.state(9, 1).status, "unknown")
        self.assertEqual(self.state(7, 7).status, "announced_end_passed_unconfirmed")
        self.assertEqual(self.state(5, 9).status, "announced_end_passed_unconfirmed")
        self.assertEqual(self.state(9, 9).status, "retirement_observed")

    def test_history_survives_retirement_and_unknown_coverage(self):
        before = self.state(5, 6)
        after = self.state(9, 9)
        self.assertEqual(before.observations, after.observations)
        self.assertEqual(after.last_observation, day(4))
        self.assertEqual(after.coverage, "unknown")
        self.assertIsNone(self.state(5, 5).last_observation)

    def test_version_isolation(self):
        other = replace(self.obs, product=replace(self.old, version="other"), evidence="other")
        self.assertIsNone(self.state(9, 9, observations=(other,)).last_observation)
        self.assertEqual(self.state(9, 9, notices=(replace(self.announcement, product=self.new),)).status,
                         "unknown")

    def test_conflicts_and_missing_revisions(self):
        conflict = replace(self.announcement, evidence="conflict", announced_end=day(7))
        self.assertEqual(self.state(9, 9, notices=(self.announcement, conflict)).status, "review_hold")
        self.assertEqual(self.state(9, 9, notices=(self.retirement,)).status, "review_hold")
        self.assertEqual(self.state(9, 9, notices=(self.announcement, self.announcement)).status,
                         "announced_end_passed_unconfirmed")
        future_conflict = replace(conflict, public_at=day(10), known_at=day(10))
        self.assertEqual(self.state(9, 9, notices=(self.announcement, future_conflict)).status,
                         "announced_end_passed_unconfirmed")

    def test_conflicting_observation_after_confirmed_end(self):
        later = Observation(self.old, "obs-2", day(6), day(7), day(8))
        self.assertEqual(self.state(9, 9, observations=(self.obs, later)).status, "review_hold")
        self.assertEqual(self.state(9, 9, observations=(self.obs, replace(later, evidence="obs-1"))).status,
                         "review_hold")

    def test_complete_revision_can_withdraw_announcement(self):
        correction = Notice(self.old, 2, "corrected", day(3), day(3))
        self.assertEqual(self.state(9, 9, notices=(correction, self.announcement)).status,
                         "no_end_in_latest_notice")
        self.assertEqual(self.state(2, 2, notices=(correction, self.announcement)).status,
                         "retirement_announced")

    def test_bad_temporal_inputs(self):
        with self.assertRaises(ValueError):
            replace(self.announcement, known_at=day(1).replace(tzinfo=None))
        with self.assertRaises(ValueError):
            replace(self.announcement, observed_end=day(9))
        with self.assertRaises(ValueError):
            replace(self.obs, public_at=day(1))
        with self.assertRaises(ValueError):
            replace(self.retirement, revision=True)
        with self.assertRaises(ValueError):
            snapshot(self.old, (), (), as_of_public=day(1).replace(tzinfo=None), as_of_known=day(2))

    def test_replacement_review_never_activates(self):
        review = ReplacementReview(self.old, self.new, day(5), day(7), "availability", None, "rights")
        complete = replace(review, calibration_evidence="calibration")
        def status(reviews, public=9, known=9, candidate=self.new):
            return replacement_review_status(self.old, candidate, reviews,
                                             as_of_public=day(public), as_of_known=day(known))
        self.assertEqual(status((complete,), known=6), "unreviewed")
        self.assertEqual(status((complete,), public=4), "unreviewed")
        self.assertEqual(status((review,)), "review_incomplete")
        self.assertEqual(status((complete,)), "references_present_not_verified")
        self.assertEqual(status((review, complete)), "review_hold")
        self.assertEqual(status((complete,), candidate=replace(self.new, version="other")), "unreviewed")
        with self.assertRaises(ValueError):
            replace(complete, candidate=self.old)

    def test_dataset_family_isolation_at_same_sensor_version(self):
        sibling = replace(self.old, dataset_id="fixture-other")
        self.assertNotEqual(sibling, self.old)
        later = Observation(sibling, "sibling-obs", day(6), day(7), day(8))
        notice = Notice(sibling, 1, "sibling-notice", day(1), day(2), announced_end=day(9))
        state = self.state(9, 9, notices=(self.announcement, self.retirement, notice),
                           observations=(self.obs, later))
        self.assertEqual(state.status, "retirement_observed")
        self.assertEqual(state.observations, (self.obs,))
        review = ReplacementReview(sibling, self.new, day(5), day(7), "a", "c", "r")
        self.assertEqual(replacement_review_status(
            self.old, self.new, (review,), as_of_public=day(9), as_of_known=day(9)), "unreviewed")
        with self.assertRaises(ValueError):
            replace(self.old, dataset_id=" ")

    def test_wrong_record_types_rejected_even_if_not_visible(self):
        future_notice = SimpleNamespace(product=self.old, revision=1, evidence="fake",
                                        public_at=day(1), known_at=day(1),
                                        announced_end=None, observed_end=day(20))
        future_obs = SimpleNamespace(product=self.new, acquired_at=day(20), evidence="fake",
                                     public_at=day(20), known_at=day(20))
        fake_review = SimpleNamespace(original=self.old, candidate=self.new,
                                      public_at=day(1), known_at=day(1),
                                      availability_evidence="a", calibration_evidence="c",
                                      rights_evidence="r")
        for bad in (future_notice, self.obs, None):
            with self.subTest(bad=type(bad).__name__), self.assertRaises(ValueError):
                self.state(9, 9, notices=(bad,))
        for bad in (future_obs, self.announcement, None):
            with self.subTest(bad=type(bad).__name__), self.assertRaises(ValueError):
                self.state(9, 9, observations=(bad,))
        for bad in (fake_review, self.announcement, None):
            with self.subTest(bad=type(bad).__name__), self.assertRaises(ValueError):
                replacement_review_status(self.old, self.new, (bad,),
                                          as_of_public=day(9), as_of_known=day(9))

    def test_typed_record_revalidated_at_boundary(self):
        bad = replace(self.retirement)
        object.__setattr__(bad, "observed_end", day(20))
        with self.assertRaises(ValueError):
            self.state(9, 9, notices=(bad,))
        bad_observation = replace(self.obs)
        object.__setattr__(bad_observation, "public_at", day(1))
        with self.assertRaises(ValueError):
            self.state(9, 9, observations=(bad_observation,))
        bad_review = ReplacementReview(self.old, self.new, day(5), day(7), "a", "c", "r")
        object.__setattr__(bad_review, "known_at", day(1))
        with self.assertRaises(ValueError):
            replacement_review_status(self.old, self.new, (bad_review,),
                                      as_of_public=day(9), as_of_known=day(9))

    def test_revision_chronology_and_cross_record_evidence_collision(self):
        reversed_notice = Notice(self.old, 2, "reverse", day(1), day(2))
        predecessor = Notice(self.old, 1, "first", day(2), day(3))
        self.assertEqual(self.state(9, 9, notices=(predecessor, reversed_notice)).status,
                         "review_hold")
        collision = replace(self.obs, evidence=self.announcement.evidence)
        self.assertEqual(self.state(9, 9, observations=(collision,)).status, "review_hold")

    def test_corrected_observed_end_and_inclusive_boundary(self):
        boundary = Observation(self.old, "at-end", day(5), day(6), day(7))
        after = Observation(self.old, "after-end", day(6), day(7), day(8))
        self.assertEqual(self.state(9, 9, observations=(boundary,)).status, "retirement_observed")
        self.assertEqual(self.state(9, 9, observations=(boundary, after)).status, "review_hold")
        correction = Notice(self.old, 3, "correction", day(9), day(10),
                            observed_end=day(6))
        notices = (self.announcement, self.retirement, correction)
        self.assertEqual(self.state(9, 9, notices, (boundary, after)).status, "review_hold")
        corrected = self.state(9, 10, notices, (boundary, after))
        self.assertEqual(corrected.status, "retirement_observed")
        self.assertEqual(corrected.observations, (boundary, after))
        self.assertEqual(corrected.last_observation, day(6))
        self.assertEqual(corrected.coverage, "unknown")


if __name__ == "__main__":
    unittest.main()
