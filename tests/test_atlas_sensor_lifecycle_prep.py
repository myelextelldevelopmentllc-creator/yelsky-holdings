"""Synthetic-only lifecycle acceptance; dates are not actual NASA facts."""
import unittest
from datetime import datetime, timezone
from dataclasses import replace

from research.atlas_sensor_lifecycle_prep import (
    Product, Notice, Observation, ReplacementReview, snapshot, replacement_review_status,
)


def day(n):
    return datetime(2026, 12, n, tzinfo=timezone.utc)


class SensorLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.old = Product("fixture mission", "Terra (synthetic)", "MODIS", "fixture-v1")
        self.new = Product("fixture mission", "successor (synthetic)", "VIIRS", "fixture-v2")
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


if __name__ == "__main__":
    unittest.main()
