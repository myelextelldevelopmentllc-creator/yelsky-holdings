"""Offline cutoff regressions for #132, including sub-microsecond evidence."""
import unittest

from research.quant_reliability import score_snapshot
from research.quant_signal_schedule import validate_schedule
from test_quant_classification_revisions import correction, run_v2, v2_fixture
from test_quant_reliability import fixture as scoring_fixture, observation
from test_quant_signal_schedule import fixture as schedule_fixture


class QuantTemporalTests(unittest.TestCase):
    def test_no_offset_carry_or_truncation_into_close_or_next_open(self):
        for field, stamp in (
            ("decision_at", "2020-06-05T19:00:00-00:60"),
            ("as_of_known", "2020-06-05T20:00:00.0000001Z"),
            ("execution_at", "2020-06-08T13:30:00.0000001Z"),
            ("execution_at", "2020-06-08T14:30:00+00:60"),
        ):
            calendar, approval, signals = schedule_fixture()
            signals[0][field] = stamp
            with self.subTest(field=field, stamp=stamp), self.assertRaises(ValueError):
                validate_schedule(calendar, approval, signals)

    def test_equivalent_offsets_at_close_and_next_open(self):
        calendar, approval, signals = schedule_fixture()
        signals[0].update(decision_at="2020-06-05T16:00:00-04:00",
                          execution_at="2020-06-08T19:00:00+05:30")
        scheduled = validate_schedule(calendar, approval, signals)["schedule"]
        self.assertEqual(scheduled[0]["execution_at"], "2020-06-08T13:30:00Z")

    def test_never_round_factor_clocks_into_cutoff(self):
        for field in ("public_at", "known_at"):
            for stamp in ("2020-06-01T20:00:00.0000001Z", "2020-06-01T21:00:00+00:60"):
                snapshot, strategy = scoring_fixture()
                snapshot["issuers"][0]["factors"]["quality"][0][field] = stamp
                with self.subTest(field=field, stamp=stamp), self.assertRaises(ValueError):
                    score_snapshot(snapshot, strategy)

    def test_latest_revision_equal_to_cutoff_wins_but_one_microsecond_later_does_not(self):
        snapshot, strategy = scoring_fixture()
        records = snapshot["issuers"][0]["factors"]["quality"]
        records.extend([
            observation(9, "eligible", public_at="2020-06-01T16:00:00.000000-04:00",
                        known_at="2020-06-02T01:30:00+05:30"),
            observation(0, "later", public_at="2020-06-01T20:00:00.000001Z",
                        known_at="2020-06-01T20:00:00.000001Z"),
        ])
        row = score_snapshot(snapshot, strategy)["results"]["1"]
        self.assertEqual(row["components"]["quality"]["revision"], "eligible")
        self.assertEqual(row["rank"], 1)

    def test_revocation_cannot_be_backdated_by_review_timestamp_truncation(self):
        snapshot, strategy = v2_fixture()
        amendment = correction(status="revoked", reviewed_at="2020-06-01T20:00:00.0000001Z")
        snapshot["issuers"][0]["classifications"].append(amendment)
        with self.assertRaises(ValueError):
            run_v2(snapshot, strategy)
        amendment["reviewed_at"] = "2020-06-01T20:00:00.000001Z"
        self.assertEqual(run_v2(snapshot, strategy)["scored_count"], 6)
        amendment["reviewed_at"] = "2020-06-01T16:00:00-04:00"
        self.assertEqual(run_v2(snapshot, strategy)["scored_count"], 5)
