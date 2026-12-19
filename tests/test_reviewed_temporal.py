"""Time precision and offset boundaries shared by the reviewed historical ledgers."""
import sqlite3
import unittest

from research import corporate_actions, entities, listing_lifecycle
from research.database import SCHEMA
from research.reviewed_temporal import utc_key

LATE = "2026-06-01T00:00:00.000001Z"
ZERO = "2026-06-01T00:00:00Z"
INVALID = ("2026-05-31T23:00:00-00:60", "2026-06-01T00:00:00+00:00:61",
           "2026-06-01T00:00:00.0000001Z", "2026-06-01T00:00:00,1234567+01:00",
           "2026-06-01T00:00:00+12:70", "0001-01-01T00:00:00+01:00")


class ReviewedTimeTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        self.db.execute("INSERT INTO listing_snapshots VALUES ('one',?,'n','o','sec','','')", (ZERO,))
        self.db.execute("INSERT INTO securities(ticker,exchange,security_type,classification,last_seen_snapshot_id) "
                        "VALUES ('AAA','TEST','equity','review','one')")
        entities.migrate(self.db)
        listing_lifecycle.migrate(self.db)
        corporate_actions.migrate(self.db)

    def test_precision_and_offset_validation(self):
        self.assertEqual(utc_key("2026-06-01T05:30:00.000001+05:30"), utc_key(LATE))
        self.assertEqual(utc_key("2026-05-31 19:00:00-0500"), utc_key(ZERO))
        self.assertLess(utc_key(ZERO), utc_key(LATE))
        for bad in INVALID:
            with self.subTest(value=bad):
                self.assertIsNone(utc_key(bad))

    def test_ticker_lookup_does_not_round_or_infer_a_timezone(self):
        values = [("first", ZERO), ("second", LATE), ("unknown", "2026-05-31T00:00:00"),
                  ("fraction", INVALID[2]), ("minutes", INVALID[0])]
        for key, stamp in values:
            self.db.execute("INSERT INTO entity_registry VALUES (?, 'listing', ?)", (key, ZERO))
            self.db.execute("INSERT INTO entity_identifiers VALUES (?, 'TICKER','AAA','TEST',?,'fixture')", (key, stamp))
        self.db.execute("PRAGMA query_only = ON")
        self.assertEqual(entities.resolve(self.db, "TICKER", "AAA", as_of=ZERO), ["first"])
        self.assertEqual(entities.resolve(self.db, "TICKER", "AAA", as_of=LATE), ["first", "second"])
        self.assertEqual(len(entities.resolve(self.db, "TICKER", "AAA")), len(values))

    def test_public_known_and_effective_limits_reject_lossy_inputs(self):
        for bad in INVALID:
            with self.subTest(value=bad):
                with self.assertRaises(ValueError):
                    entities.resolve(self.db, "CIK", "0000000001", as_of=bad)
                with self.assertRaises(ValueError):
                    listing_lifecycle.events_as_of(self.db, as_of_public=ZERO, as_of_known=LATE, as_of_valid=bad)
                with self.assertRaises(ValueError):
                    corporate_actions.observations_as_of(self.db, as_of_public=bad, as_of_known=LATE)
                with self.assertRaises(ValueError):
                    entities.resolve_listing_instruments(self.db, 1, as_of_public=ZERO, as_of_known=bad, as_of_valid=LATE)

    def test_invalid_precision_never_enters_reviewed_records(self):
        before = self.db.total_changes
        review = dict(source="fixture", source_record_id="one", evidence_url="https://example.org/fixture",
                      reviewer="fixture", review_note="Checked", public_available_at=ZERO,
                      first_known_at=LATE, observed_at=LATE, reviewed_at=INVALID[2])
        with self.assertRaises(ValueError):
            listing_lifecycle.record_event(self.db, lifecycle_id="00000000-0000-0000-0000-000000000011",
                security_id=1, event_type="delisted", effective_at=ZERO, **review)
        with self.assertRaises(ValueError):
            corporate_actions.record_observation(self.db, security_id=1, action_type="split",
                ratio_numerator=2, ratio_denominator=1, **review)
        with self.assertRaises(ValueError):
            entities.create_instrument(self.db, instrument_type="equity_share", reviewer="fixture",
                note="checked", created_at=INVALID[2], evidence_url="https://example.org/instrument")
        self.assertEqual(self.db.total_changes, before)
