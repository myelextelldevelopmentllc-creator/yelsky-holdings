"""Corporate-action ledger tests for evidence, revisions and point-in-time reads."""
import sqlite3
import unittest

from research.corporate_actions import (migrate, observations_as_of,
                                        observations_for_instrument,
                                        record_observation, rollback)
from research.database import SCHEMA
from research.entities import create_instrument, link_listing_instrument, migrate as migrate_entities


class CorporateActionLedgerTests(unittest.TestCase):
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
        self.common = dict(security_id=self.security_id, action_type='split',
            public_available_at='2026-01-02T00:00:00Z', first_known_at='2026-01-03T00:00:00Z',
            observed_at='2026-01-03T00:01:00Z', source='official test source', source_record_id='split-1',
            evidence_url='https://example.org/action', reviewer='analyst',
            reviewed_at='2026-01-03T00:02:00Z', review_note='Source record checked.',
            ex_date='2026-02-01', effective_date='2026-02-01', ratio_numerator='4', ratio_denominator='1')

    def test_idempotent_revisions_and_dual_cutoffs(self):
        first = record_observation(self.db, **self.common)
        self.assertEqual(first, record_observation(self.db, **self.common))
        self.assertEqual(len(observations_as_of(self.db, as_of_public='2026-01-02T00:00:00Z',
            as_of_known='2026-01-02T23:59:59Z')), 0)
        self.assertEqual(observations_as_of(self.db, as_of_public='2026-01-02T00:00:00Z',
            as_of_known='2026-01-03T00:01:59.999999Z'), [])
        initial = observations_as_of(self.db, as_of_public='2026-01-02T00:00:00Z',
                                     as_of_known='2026-01-03T00:02:00Z')
        self.assertEqual(len(initial), 1)
        revised = dict(self.common, ratio_numerator='3', observed_at='2026-01-04T00:00:00Z',
                       first_known_at='2026-01-04T00:00:00Z', reviewed_at='2026-01-04T00:00:00Z', review_note='Later source correction reviewed.')
        second = record_observation(self.db, **revised)
        self.assertNotEqual(first, second)
        self.assertEqual(len(observations_as_of(self.db, as_of_public='2026-01-02T00:00:00Z',
            as_of_known='2026-01-03T23:59:59Z')), 1)
        self.assertEqual(len(observations_as_of(self.db, as_of_public='2026-01-02T00:00:00Z',
            as_of_known='2026-01-04T00:00:00Z')), 2)

    def test_validation_and_cash_distribution(self):
        for change, error in (({'evidence_url':'http://example.org/action'}, 'evidence_url_https_required'),
                              ({'ratio_denominator':'0'}, 'ratio_denominator_invalid'),
                              ({'reviewer':''}, 'reviewer_required'),
                              ({'ex_date':'2026-02-30'}, 'ex_date_invalid')):
            with self.subTest(change=change), self.assertRaisesRegex(ValueError, error):
                record_observation(self.db, **dict(self.common, **change))
        cash = dict(self.common, action_type='cash_dividend', source_record_id='div-1',
                    ratio_numerator=None, ratio_denominator=None, cash_amount='0.25', currency='usd',
                    ex_date='2026-03-01', effective_date=None)
        observation = record_observation(self.db, **cash)
        row = next(item for item in observations_as_of(self.db, as_of_public='2026-04-01T00:00:00Z',
            as_of_known='2026-04-01T00:00:00Z') if item['observation_id'] == observation)
        self.assertEqual((row['cash_amount'], row['currency']), ('0.25', 'USD'))
        with self.assertRaisesRegex(ValueError, 'cash_dividend_amount_and_currency_required'):
            record_observation(self.db, **dict(cash, source_record_id='div-2', currency=None))

    def test_migration_rollback_preserves_legacy_and_caller_writes(self):
        before = self.db.execute('SELECT * FROM securities').fetchall()
        self.db.execute("CREATE TABLE caller_work (value TEXT)")
        self.db.execute("INSERT INTO caller_work VALUES ('caller-owned')")
        # This ledger owns only its pilot table, and can be re-created idempotently.
        self.assertEqual(migrate(self.db), 0)
        self.assertEqual(migrate(self.db), 0)
        rollback(self.db)
        rollback(self.db)
        self.assertEqual(len(self.db.execute('SELECT * FROM securities').fetchall()), len(before))
        self.assertEqual(self.db.execute("SELECT value FROM caller_work").fetchone()[0], 'caller-owned')
        self.assertIsNone(self.db.execute("SELECT name FROM sqlite_master WHERE name='corporate_action_observations'").fetchone())

    def test_instrument_resolution_uses_explicit_link_and_independent_cutoffs(self):
        migrate_entities(self.db)
        instrument = create_instrument(self.db, instrument_type='equity_share',
            instrument_id='00000000-0000-0000-0000-000000000011',
            evidence_url='https://example.org/instrument', reviewer='analyst',
            note='Instrument record reviewed.', created_at='2024-01-01T00:00:00Z')
        link_listing_instrument(self.db, security_id=self.security_id, instrument_id=instrument,
            public_available_at='2024-01-01T00:00:00Z', first_known_at='2026-01-01T00:00:00Z',
            valid_from='2025-01-01T00:00:00Z', valid_until='2026-01-01T00:00:00Z',
            source='reviewed listing record', evidence_url='https://example.org/link',
            reviewer='analyst', reviewed_at='2026-01-01T00:01:00Z', note='Explicit listing link.')
        observation = record_observation(self.db, **self.common)
        # Even with a later public/known cutoff, the link is not valid before its start.
        self.assertEqual(observations_for_instrument(self.db, instrument,
            as_of_public='2026-01-04T00:00:00Z', as_of_known='2026-01-04T00:00:00Z',
            as_of_valid='2024-12-31T23:59:59Z'), [])
        # A late public/known cutoff can resolve the relationship at an earlier valid time.
        rows = observations_for_instrument(self.db, instrument,
            as_of_public='2026-01-04T00:00:00Z', as_of_known='2026-01-04T00:00:00Z',
            as_of_valid='2025-06-01T00:00:00Z')
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['observation_id'], observation)
        self.assertEqual(rows[0]['instrument_id'], instrument)
        # Corporate-action visibility is still gated by its own public and known times.
        self.assertEqual(observations_for_instrument(self.db, instrument,
            as_of_public='2026-01-01T23:59:59Z', as_of_known='2026-01-04T00:00:00Z',
            as_of_valid='2025-06-01T00:00:00Z'), [])


if __name__ == '__main__':
    unittest.main()
