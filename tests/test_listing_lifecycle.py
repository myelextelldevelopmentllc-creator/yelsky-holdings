"""Listing lifecycle history retains explicit evidence and separate time axes."""
import sqlite3
import unittest

from research.database import SCHEMA
from research.listing_lifecycle import events_as_of, migrate, record_event, rollback


class ListingLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        self.db.execute("INSERT INTO listing_snapshots VALUES ('one','2026-01-01T00:00:00Z','n','o','sec','','')")
        self.db.execute("INSERT INTO securities(ticker,exchange,cik,security_type,classification,last_seen_snapshot_id) "
                        "VALUES ('AAA','NASDAQ',NULL,'equity','review','one')")
        self.security_id = self.db.execute('SELECT security_id FROM securities').fetchone()[0]
        self.db.commit()
        self.addCleanup(self.db.close)
        migrate(self.db)
        self.lifecycle_id = '00000000-0000-0000-0000-000000000001'
        self.common = dict(lifecycle_id=self.lifecycle_id, security_id=self.security_id,
            event_type='listed', effective_at='2010-01-01T00:00:00Z',
            public_available_at='2010-01-02T00:00:00Z', first_known_at='2026-01-02T00:00:00Z',
            observed_at='2026-01-02T00:00:00Z', source='official exchange notice',
            source_record_id='listing-start-1', evidence_url='https://example.org/listing',
            reviewer='analyst', reviewed_at='2026-01-02T00:01:00Z', review_note='Notice verified.')

    def test_three_cutoffs_are_independent_and_history_is_not_collapsed(self):
        listed = record_event(self.db, **self.common)
        self.assertEqual(listed, record_event(self.db, **self.common))
        delisted = record_event(self.db, **dict(self.common, event_type='delisted',
            effective_at='2024-06-01T00:00:00Z', public_available_at='2024-06-02T00:00:00Z',
            first_known_at='2026-02-01T00:00:00Z', observed_at='2026-02-01T00:00:00Z',
            reviewed_at='2026-02-01T00:00:00.000001Z', source_record_id='delisting-1', review_note='Official delisting notice verified.'))
        # Public and local-known cutoffs do not substitute for effective time.
        self.assertEqual(events_as_of(self.db, as_of_public='2026-01-01T00:00:00Z',
            as_of_known='2026-01-03T00:00:00Z', as_of_valid='2009-12-31T00:00:00Z'), [])
        rows = events_as_of(self.db, as_of_public='2026-01-01T00:00:00Z',
            as_of_known='2026-01-03T00:00:00Z', as_of_valid='2025-01-01T00:00:00Z')
        self.assertEqual([row['observation_id'] for row in rows], [listed])
        # The delisting is public by the public cutoff but not yet known locally.
        rows = events_as_of(self.db, as_of_public='2026-02-01T00:00:00Z',
            as_of_known='2026-01-31T23:59:59Z', as_of_valid='2025-01-01T00:00:00Z')
        self.assertEqual([row['observation_id'] for row in rows], [listed])
        # Known but not yet reviewed is not available as reviewed evidence.
        rows = events_as_of(self.db, as_of_public='2026-02-01T00:00:00Z',
            as_of_known='2026-02-01T00:00:00Z', as_of_valid='2025-01-01T00:00:00Z')
        self.assertEqual([row['observation_id'] for row in rows], [listed])
        # Once reviewed, both historical events are returned; no status is inferred.
        rows = events_as_of(self.db, as_of_public='2026-02-01T00:00:00Z',
            as_of_known='2026-02-01T00:00:00.000001Z', as_of_valid='2025-01-01T00:00:00Z')
        self.assertEqual({row['observation_id'] for row in rows}, {listed, delisted})
        self.assertEqual({row['event_type'] for row in rows}, {'listed', 'delisted'})

    def test_review_validation_and_rollback_leave_snapshot_data(self):
        with self.assertRaisesRegex(ValueError, 'evidence_url_https_required'):
            record_event(self.db, **dict(self.common, evidence_url='http://example.org/listing'))
        with self.assertRaisesRegex(ValueError, 'effective_at_timezone_required'):
            record_event(self.db, **dict(self.common, effective_at='2010-01-01'))
        before = self.db.execute('SELECT COUNT(*) FROM securities').fetchone()[0]
        rollback(self.db)
        rollback(self.db)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM securities').fetchone()[0], before)
        self.assertIsNone(self.db.execute("SELECT name FROM sqlite_master WHERE name='listing_lifecycle_observations'").fetchone())


if __name__ == '__main__':
    unittest.main()
