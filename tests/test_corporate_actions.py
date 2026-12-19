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


class CorporateActionPrecisionTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.db.row_factory = sqlite3.Row
        self.addCleanup(self.db.close)
        self.db.executescript(SCHEMA)
        self.db.execute("INSERT INTO listing_snapshots VALUES ('one','2026-01-01T00:00:00Z','n','o','sec','','')")
        self.db.execute("INSERT INTO securities(ticker,exchange,cik,security_type,classification,last_seen_snapshot_id) "
                        "VALUES ('AAA','NASDAQ',NULL,'equity','review','one')")
        self.db.commit()
        migrate(self.db)
        self.common = dict(security_id=1, action_type='cash_dividend',
            public_available_at='2026-01-02T00:00:00Z', first_known_at='2026-01-03T00:00:00Z',
            observed_at='2026-01-03T00:01:00Z', source='fixture', source_record_id='precision',
            evidence_url='https://example.org/action', reviewer='analyst',
            reviewed_at='2026-01-03T00:02:00Z', review_note='Reviewed fixture.',
            ex_date='2026-02-01', cash_amount='1.23456789', currency='USD')

    def row(self, observation):
        return dict(self.db.execute('SELECT * FROM corporate_action_observations WHERE observation_id=?',
                                    (observation,)).fetchone())

    def assert_identifiers(self, row):
        import hashlib
        import json
        from uuid import NAMESPACE_URL, uuid5
        seed = json.dumps([row['security_id'], row['source'], row['source_record_id']], separators=(',', ':'))
        action = str(uuid5(NAMESPACE_URL, 'https://yelsky.local/corporate-action/' + seed))
        fields = ('action_type', 'announcement_date', 'ex_date', 'record_date', 'pay_date',
                  'effective_date', 'ratio_numerator', 'ratio_denominator', 'cash_amount', 'currency',
                  'public_available_at', 'first_known_at', 'observed_at', 'evidence_url',
                  'reviewer', 'reviewed_at', 'review_note')
        revision = hashlib.sha256(json.dumps([row[key] for key in fields], separators=(',', ':'),
                                             ensure_ascii=True).encode()).hexdigest()
        self.assertEqual(row['action_id'], action)
        self.assertEqual(row['revision_key'], revision)
        self.assertEqual(row['observation_id'], str(uuid5(NAMESPACE_URL,
                         f'https://yelsky.local/corporate-action-observation/{action}/{revision}')))

    def test_dividend_exact_and_idempotent_across_contexts(self):
        from decimal import localcontext, Inexact, Rounded, ROUND_DOWN, ROUND_UP
        from fractions import Fraction
        for amount in ('1.23456789', '1.23456789012345678901234567890123456789'):
            identifiers = set()
            for precision, rounding in ((6, ROUND_DOWN), (28, ROUND_UP), (80, ROUND_DOWN)):
                with self.subTest(amount=amount, precision=precision), localcontext() as ctx:
                    ctx.prec, ctx.rounding = precision, rounding
                    ctx.traps[Inexact] = ctx.traps[Rounded] = True
                    observation = record_observation(self.db, **dict(self.common, cash_amount=amount))
                    row = self.row(observation)
                    self.assertEqual(row['cash_amount'], amount)
                    self.assertEqual(Fraction(row['cash_amount']), Fraction(amount))
                    self.assert_identifiers(row)
                    identifiers.add(observation)
            self.assertEqual(len(identifiers), 1)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM corporate_action_observations').fetchone()[0], 2)

    def test_split_components_exact_with_tight_exponent_limits(self):
        from decimal import localcontext, Inexact, Rounded, Overflow, Underflow
        from fractions import Fraction
        numerator = '123456789.12345678901234567890123456789'
        denominator = '0.00000000012345678901234567890123456789'
        ids = set()
        for precision in (3, 28, 90):
            with self.subTest(precision=precision), localcontext() as ctx:
                ctx.prec, ctx.Emax, ctx.Emin = precision, 3, -3
                for signal in (Inexact, Rounded, Overflow, Underflow):
                    ctx.traps[signal] = True
                observation = record_observation(self.db, **dict(self.common, action_type='split',
                    ratio_numerator=numerator, ratio_denominator=denominator, cash_amount=None, currency=None))
                row = self.row(observation)
                self.assertEqual((row['ratio_numerator'], row['ratio_denominator']), (numerator, denominator))
                self.assertEqual(Fraction(row['ratio_numerator']) / Fraction(row['ratio_denominator']),
                                 Fraction(numerator) / Fraction(denominator))
                self.assert_identifiers(row)
                ids.add(observation)
        self.assertEqual(len(ids), 1)

    def test_canonical_spellings_preserve_legacy_identifiers(self):
        from decimal import Decimal, localcontext
        from fractions import Fraction
        for expected, forms in (('1200', ('1200.00', '12E2', 1200)),
                                ('0.25', ('+0.2500', '25e-2', Decimal('0.250'))),
                                ('-0', ('-0.000', '-0E+8', Decimal('-0'))),
                                ('0', ('0.000', '0E-99', 0)),
                                ('-0.25', ('-0.2500', '-25e-2', Decimal('-0.25')))):
            original = record_observation(self.db, **dict(self.common, cash_amount=expected))
            if expected == '0.25':
                self.assertEqual(original, '30c8f714-5a31-59b9-bc51-db1b8f7d3c66')
            with localcontext() as ctx:
                ctx.prec = 1
                for form in forms:
                    with self.subTest(expected=expected, form=form):
                        self.assertEqual(record_observation(self.db, **dict(self.common, cash_amount=form)), original)
                        self.assertEqual(self.row(original)['cash_amount'], expected)
                        self.assertEqual(Fraction(self.row(original)['cash_amount']), Fraction(expected))
                        self.assert_identifiers(self.row(original))

    def test_historical_rounded_record_preserved_and_new_revision_distinct(self):
        from decimal import localcontext
        from fractions import Fraction
        old = record_observation(self.db, **dict(self.common, cash_amount='1.23457'))
        before = self.row(old)
        self.assertEqual(migrate(self.db), 1)
        revised = dict(self.common, cash_amount='1.23456789', public_available_at='2026-01-04T00:00:00Z',
                       first_known_at='2026-01-04T00:01:00Z', observed_at='2026-01-04T00:02:00Z',
                       reviewed_at='2026-01-04T00:03:00Z', review_note='New exact source revision reviewed.')
        with localcontext() as ctx:
            ctx.prec = 6
            new = record_observation(self.db, **revised)
            self.assertEqual(new, record_observation(self.db, **revised))
        self.assertNotEqual(new, old)
        self.assertEqual(self.row(old), before)
        self.assertEqual(self.row(new)['action_id'], before['action_id'])
        self.assertNotEqual(self.row(new)['revision_key'], before['revision_key'])
        self.assertEqual(Fraction(self.row(new)['cash_amount']), Fraction(123456789, 100000000))
        self.assert_identifiers(self.row(new))
        for public, known in (('2026-01-03T23:59:59Z', '2026-01-05T00:00:00Z'),
                              ('2026-01-05T00:00:00Z', '2026-01-04T00:02:59.999999Z')):
            rows = observations_as_of(self.db, as_of_public=public, as_of_known=known)
            self.assertEqual(rows, [before])
        rows = observations_as_of(self.db, as_of_public='2026-01-05T00:00:00Z',
                                  as_of_known='2026-01-04T00:03:00Z')
        self.assertEqual({row['observation_id'] for row in rows}, {old, new})
        self.assertEqual(self.db.execute('PRAGMA foreign_key_check').fetchall(), [])

    def test_distinct_exact_values_do_not_collapse_revision(self):
        from decimal import localcontext
        with localcontext() as ctx:
            ctx.prec = 6
            ids = [record_observation(self.db, **dict(self.common, cash_amount=value))
                   for value in ('1.23456789', '1.23456788')]
        rows = [self.row(observation) for observation in ids]
        self.assertNotEqual(ids[0], ids[1])
        self.assertEqual(rows[0]['action_id'], rows[1]['action_id'])
        self.assertNotEqual(rows[0]['revision_key'], rows[1]['revision_key'])
        self.assertEqual([row['cash_amount'] for row in rows], ['1.23456789', '1.23456788'])
        for row in rows:
            self.assert_identifiers(row)

    def test_bounded_exact_serialization_and_invalid_values_no_writes(self):
        from decimal import localcontext
        from fractions import Fraction
        with localcontext() as ctx:
            ctx.prec = 6
            for value in ('1e99', '1e-98', '-1e98', '1.' + '2' * 98):
                observation = record_observation(self.db, **dict(self.common, cash_amount=value))
                row = self.row(observation)
                self.assertEqual(len(row['cash_amount']), 100)
                self.assertEqual(Fraction(row['cash_amount']), Fraction(value))
            before = [tuple(row) for row in self.db.execute('SELECT * FROM corporate_action_observations ORDER BY observation_id')]
            for field, value in (('cash_amount', '1e100'), ('cash_amount', '1e-99'),
                                 ('cash_amount', '1e1000000000'), ('cash_amount', '1e-1000000000'),
                                 ('cash_amount', 'NaN'), ('cash_amount', 'Infinity'),
                                 ('ratio_numerator', '0'), ('ratio_denominator', '-1'),
                                 ('ratio_numerator', '1e100'), ('ratio_denominator', '1e-99')):
                with self.subTest(field=field, value=value), self.assertRaisesRegex(ValueError, field + '_invalid'):
                    record_observation(self.db, **dict(self.common, **{field: value}))
            after = [tuple(row) for row in self.db.execute('SELECT * FROM corporate_action_observations ORDER BY observation_id')]
            self.assertEqual(after, before)


if __name__ == '__main__':
    unittest.main()
