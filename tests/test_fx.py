"""FX normalization tests for precision, provenance and point-in-time selection."""
import sqlite3
import unittest
from decimal import Decimal

from research.fx import (convert_amount, get_rate, migrate, rates_as_of,
                         record_rate_observation, rollback)


class FxLedgerTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        migrate(self.db)
        self.addCleanup(self.db.close)
        self.common = dict(
            fixing_date="2026-11-27",
            base_currency="EUR",
            quote_currency="USD",
            rate="1.23456789",
            rate_kind="reference_fixing",
            source="Synthetic fixture",
            source_series_key="fixture:EUR/USD:reference",
            source_record_id="2026-11-27",
            revision_key="r1",
            evidence_url="https://example.test/fx/source-record",
            first_known_at="2026-11-28T10:01:00Z",
            retrieved_at="2026-11-28T10:01:00Z",
            public_availability_precision="timestamp",
            public_available_at="2026-11-28T09:00:00Z",
            source_rate_value="1.23456789",
        )

    def record(self, **changes):
        return record_rate_observation(self.db, **dict(self.common, **changes))

    def query(self, **changes):
        values = dict(
            base_currency="EUR", quote_currency="USD", fixing_date="2026-11-27",
            rate_kind="reference_fixing", as_of_public="2026-11-29T00:00:00Z",
            as_of_known="2026-11-29T00:00:00Z",
        )
        values.update(changes)
        return rates_as_of(self.db, **values)

    def test_migration_is_additive_idempotent_and_rollback_scoped(self):
        self.db.execute("CREATE TABLE caller_owned(value TEXT)")
        self.db.execute("INSERT INTO caller_owned VALUES ('preserve')")
        self.assertEqual(migrate(self.db), 0)
        self.assertEqual(migrate(self.db), 0)
        rollback(self.db)
        rollback(self.db)
        self.assertEqual(self.db.execute("SELECT value FROM caller_owned").fetchone()[0], "preserve")
        self.assertIsNone(self.db.execute(
            "SELECT name FROM sqlite_master WHERE name='fx_rate_observations'"
        ).fetchone())
        self.assertIsNone(self.db.execute(
            "SELECT name FROM sqlite_master WHERE name='fx_rate_retrievals'"
        ).fetchone())

    def test_exact_pair_public_and_known_cutoffs(self):
        observation_id = self.record()
        self.assertEqual(self.query(as_of_public="2026-11-28T08:59:59Z"), [])
        self.assertEqual(self.query(as_of_known="2026-11-28T10:00:59Z"), [])
        result = self.query()
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["observation_id"], observation_id)
        self.assertEqual(result[0]["units"], "quote_per_base")
        self.assertEqual(result[0]["rate"], "1.23456789")

    def test_revisions_append_and_latest_is_bounded_by_both_cutoffs(self):
        first = self.record()
        second = self.record(
            rate="1.25", source_rate_value="1.2500", revision_key="r2",
            source_record_id="2026-11-27-revised", public_available_at="2026-11-29T08:00:00Z",
            first_known_at="2026-11-29T08:01:00Z", retrieved_at="2026-11-29T08:01:00Z",
        )
        self.assertNotEqual(first, second)
        earlier_public = self.query(as_of_public="2026-11-29T07:59:59Z")
        self.assertEqual([row["observation_id"] for row in earlier_public], [first])
        earlier_known = self.query(as_of_known="2026-11-29T08:00:59Z")
        self.assertEqual([row["observation_id"] for row in earlier_known], [first])
        current = self.query(as_of_public="2026-11-29T09:00:00Z",
                             as_of_known="2026-11-29T09:00:00Z")
        self.assertEqual([row["observation_id"] for row in current], [second])
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM fx_rate_observations").fetchone()[0], 2)

    def test_date_precision_is_conservative_for_intraday_cutoffs(self):
        self.record(
            public_availability_precision="date", public_available_at=None,
            public_available_date="2026-11-28",
        )
        self.assertEqual(self.query(as_of_public="2026-11-28T23:59:59Z"), [])
        self.assertEqual(len(self.query(as_of_public="2026-11-29T00:00:00Z")), 1)
        self.assertEqual(len(self.query(as_of_public="2026-11-28")), 1)

    def test_unknown_public_time_is_not_claimed_available(self):
        self.record(public_availability_precision="unknown", public_available_at=None)
        self.assertEqual(self.query(), [])

    def test_works_with_default_sqlite_tuple_rows(self):
        db = sqlite3.connect(":memory:")
        try:
            migrate(db)
            record_rate_observation(db, **self.common)
            rows = rates_as_of(
                db, base_currency="EUR", quote_currency="USD", fixing_date="2026-11-27",
                rate_kind="reference_fixing", as_of_public="2026-11-29T00:00:00Z",
                as_of_known="2026-11-29T00:00:00Z",
            )
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["rate"], "1.23456789")
            converted = convert_amount(
                db, amount="2", base_currency="EUR", quote_currency="USD",
                fixing_date="2026-11-27", rate_kind="reference_fixing",
                as_of_public="2026-11-29T00:00:00Z", as_of_known="2026-11-29T00:00:00Z",
            )
            self.assertEqual(converted["converted_amount"], "2.46913578")
        finally:
            db.close()

    def test_conversion_uses_decimal_and_returns_rate_provenance(self):
        source_published = "2026-11-28T10:00:00+01:00"
        source_fixing = "2026-11-27T16:15:00+01:00"
        observation_id = self.record(public_available_at=source_published, fixing_at=source_fixing)
        converted = convert_amount(
            self.db, amount=Decimal("1.25"), base_currency="EUR", quote_currency="USD",
            fixing_date="2026-11-27", rate_kind="reference_fixing",
            as_of_public="2026-11-29T00:00:00Z", as_of_known="2026-11-29T00:00:00Z",
        )
        self.assertEqual(converted["original_amount"], "1.25")
        self.assertEqual(converted["original_currency"], "EUR")
        self.assertEqual(converted["converted_amount"], "1.5432098625")
        self.assertEqual(converted["converted_currency"], "USD")
        self.assertEqual(converted["observation_id"], observation_id)
        self.assertEqual(converted["revision_key"], "r1")
        self.assertEqual(converted["public_available_at"], "2026-11-28T09:00:00+00:00")
        self.assertEqual(converted["source_public_available_at"], source_published)
        self.assertEqual(converted["fixing_at"], "2026-11-27T15:15:00+00:00")
        self.assertEqual(converted["source_fixing_at"], source_fixing)
        self.assertEqual(converted["first_retrieved_at"], "2026-11-28T10:01:00+00:00")

    def test_no_forward_fill_reciprocal_cross_rate_or_rate_kind_mixing(self):
        self.record()
        self.assertEqual(self.query(fixing_date="2026-11-28"), [])
        self.assertEqual(self.query(base_currency="USD", quote_currency="EUR"), [])
        self.assertEqual(self.query(rate_kind="market_quote"), [])
        self.assertIsNone(get_rate(
            self.db, base_currency="EUR", quote_currency="USD", fixing_date="2026-11-28",
            rate_kind="reference_fixing", as_of_public="2026-11-29", as_of_known="2026-11-29T00:00:00Z",
        ))

    def test_source_pair_rewrite_and_same_revision_changes_are_rejected(self):
        with self.assertRaisesRegex(ValueError, "reciprocal_or_pair_rewrite_not_supported"):
            self.record(source_base_currency="USD", source_quote_currency="EUR")
        self.record()
        with self.assertRaisesRegex(ValueError, "revision_content_conflict_new_revision_required"):
            self.record(rate="1.3", source_rate_value="1.3")

    def test_validation_requires_timezone_directed_pair_and_decimal_input(self):
        cases = (
            ({"base_currency": "EUR", "quote_currency": "EUR"}, "currency_pair_must_differ"),
            ({"rate": "0"}, "rate_invalid"),
            ({"rate": 1.2}, "rate_invalid"),
            ({"first_known_at": "2026-11-28T10:01:00"}, "first_known_at_timezone_required"),
            ({"public_availability_precision": "timestamp", "public_available_at": None}, "public_timestamp_required"),
            ({"evidence_url": "http://example.test/fx"}, "evidence_url_https_required"),
        )
        for change, expected in cases:
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, expected):
                self.record(**change)
        with self.assertRaisesRegex(ValueError, "amount_invalid"):
            convert_amount(
                self.db, amount=1.2, base_currency="EUR", quote_currency="USD",
                fixing_date="2026-11-27", rate_kind="reference_fixing",
                as_of_public="2026-11-29", as_of_known="2026-11-29T00:00:00Z",
            )

    def test_same_observation_can_record_a_later_retrieval_without_rewriting_first_known(self):
        observation_id = self.record()
        self.assertEqual(self.record(
            first_known_at="2026-11-29T10:00:00Z", retrieved_at="2026-11-29T10:00:00Z"
        ), observation_id)
        row = self.db.execute(
            "SELECT first_known_at FROM fx_rate_observations WHERE observation_id=?", (observation_id,)
        ).fetchone()
        self.assertEqual(row["first_known_at"], "2026-11-28T10:01:00+00:00")
        events = self.db.execute(
            "SELECT retrieved_at FROM fx_rate_retrievals WHERE observation_id=? ORDER BY retrieved_at",
            (observation_id,),
        ).fetchall()
        self.assertEqual([event[0] for event in events], [
            "2026-11-28T10:01:00+00:00", "2026-11-29T10:00:00+00:00"
        ])
        before_second_retrieval = convert_amount(
            self.db, amount="1", base_currency="EUR", quote_currency="USD",
            fixing_date="2026-11-27", rate_kind="reference_fixing",
            as_of_public="2026-11-29T00:00:00Z", as_of_known="2026-11-29T09:59:59Z",
        )
        after_second_retrieval = convert_amount(
            self.db, amount="1", base_currency="EUR", quote_currency="USD",
            fixing_date="2026-11-27", rate_kind="reference_fixing",
            as_of_public="2026-11-29T00:00:00Z", as_of_known="2026-11-29T10:00:01Z",
        )
        self.assertEqual(before_second_retrieval["last_retrieved_at"], events[0][0])
        self.assertEqual(after_second_retrieval["last_retrieved_at"], events[1][0])

    def test_fractional_second_cutoffs_and_revision_order(self):
        first = self.record()
        later = self.record(revision_key="r2", rate="1.25", source_rate_value="1.25",
            first_known_at="2026-11-28T10:01:00.000001Z",
            retrieved_at="2026-11-28T10:01:00.000001Z")
        self.assertEqual([row["observation_id"] for row in self.query(
            as_of_known="2026-11-28T10:01:00Z")], [first])
        self.assertEqual([row["observation_id"] for row in self.query(
            as_of_known="2026-11-28T05:01:00.000001-05:00")], [later])

    def test_first_known_without_eligible_retrieval_is_not_available(self):
        self.record(retrieved_at="2026-11-28T10:01:00.000001Z")
        self.assertEqual(self.query(as_of_known="2026-11-28T10:01:00Z"), [])
        self.assertEqual(len(self.query(as_of_known="2026-11-28T10:01:00.000001Z")), 1)

    def test_equal_known_revisions_are_ambiguous(self):
        self.record()
        self.record(revision_key="r2", rate="1.25", source_rate_value="1.25")
        self.assertEqual(len(self.query()), 2)
        with self.assertRaisesRegex(ValueError, "rate_ambiguous"):
            get_rate(self.db, base_currency="EUR", quote_currency="USD",
                fixing_date="2026-11-27", rate_kind="reference_fixing",
                as_of_public="2026-11-29", as_of_known="2026-11-29T00:00:00Z")

    def test_high_precision_conversion_does_not_round(self):
        from decimal import localcontext
        rate = "1.123456789012345678901234567890123456789"
        amount = "987654321098765432109876543210.123456789"
        with localcontext() as context:
            context.prec = 100
            expected = format(Decimal(rate) * Decimal(amount), "f").rstrip("0").rstrip(".")
        with localcontext() as context:
            context.prec = 12
            self.record(rate=rate, source_rate_value=rate)
            result = convert_amount(self.db, amount=amount, base_currency="EUR",
                quote_currency="USD", fixing_date="2026-11-27", rate_kind="reference_fixing",
                as_of_public="2026-11-29", as_of_known="2026-11-29T00:00:00Z")
        self.assertEqual(result["rate"], rate)
        self.assertEqual(result["original_amount"], amount)
        self.assertEqual(result["converted_amount"], expected)

    def test_retrieval_extrema_at_fractional_boundary(self):
        first = self.record()
        self.assertEqual(first, self.record(retrieved_at="2026-11-28T10:01:00.1Z"))
        for cutoff, expected in (("2026-11-28T10:01:00Z","2026-11-28T10:01:00+00:00"),
                                 ("2026-11-28T10:01:00.1Z","2026-11-28T10:01:00.100000+00:00")):
            result=convert_amount(self.db, amount="1", base_currency="EUR",
                quote_currency="USD", fixing_date="2026-11-27", rate_kind="reference_fixing",
                as_of_public="2026-11-29", as_of_known=cutoff)
            self.assertEqual(result["first_retrieved_at"], "2026-11-28T10:01:00+00:00")
            self.assertEqual(result["last_retrieved_at"], expected)

    def test_reject_impossible_fixing_and_backdated_replay(self):
        with self.assertRaisesRegex(ValueError, "fixing_after_publication"):
            self.record(fixing_at="2026-11-28T09:30:00Z")
        self.record()
        with self.assertRaisesRegex(ValueError, "first_known_rewrite_not_supported"):
            self.record(first_known_at="2026-11-28T09:59:00Z",
                        retrieved_at="2026-11-28T10:00:00Z")


if __name__ == "__main__":
    unittest.main()
