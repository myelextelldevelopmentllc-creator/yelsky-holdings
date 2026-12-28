"""Identity pilot regressions for legacy data, ambiguity and transaction safety."""
import sqlite3
import unittest
from research.database import SCHEMA
from research.entities import (assign_instrument_identifier, assign_listing_identifier,
                               create_instrument, link_instrument_issuer, link_listing_instrument,
                               migrate, resolve, resolve_instrument_identifier,
                               resolve_instrument_issuers, resolve_listing_instruments,
                               resolve_listing_identifier, rollback)


class EntityTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        self.addCleanup(self.db.close)
        self.db.execute("INSERT INTO issuers VALUES ('0000000001','Issuer',NULL,NULL,'2026-01-01')")
        self.db.execute("INSERT INTO security_observations VALUES "
                        "('sec','0000000001','AAA','','SEC fixture','2026-01-01T00:00:00Z','unverified')")
        self.db.execute("INSERT INTO listing_snapshots VALUES "
                        "('one','2026-01-02T00:00:00Z','n','o','sec','','')")
        for exchange in ['NASDAQ', 'NYSE']:
            self.db.execute("INSERT INTO listing_observations VALUES "
                            "('one','AAA',?,'Issuer','N','N','review','','0000000001','fixture')", (exchange,))
            self.db.execute("INSERT INTO securities(ticker,exchange,cik,security_type,classification,last_seen_snapshot_id) "
                            "VALUES ('AAA',?,'0000000001','unverified','review','one')", (exchange,))
        self.db.commit()

    def legacy(self):
        return {table: [tuple(row) for row in self.db.execute('SELECT * FROM ' + table)]
                for table in ('issuers', 'security_observations', 'securities', 'listing_snapshots',
                              'listing_observations', 'prices', 'financial_facts', 'screen_results')}

    def test_idempotency_and_legacy_preservation(self):
        before = self.legacy()
        first = migrate(self.db)
        identifiers = [tuple(r) for r in self.db.execute('SELECT * FROM entity_identifiers')]
        self.assertEqual(first, migrate(self.db))
        self.assertEqual(identifiers, [tuple(r) for r in self.db.execute('SELECT * FROM entity_identifiers')])
        self.assertEqual(before, self.legacy())
        self.assertEqual(first['entity_registry'], 3)
        self.assertEqual(self.db.execute('PRAGMA foreign_key_check').fetchall(), [])

    def test_collision_and_cutoff(self):
        migrate(self.db)
        self.assertEqual(len(resolve(self.db, 'TICKER', 'AAA')), 2)
        self.assertEqual(len(resolve(self.db, 'TICKER', 'AAA', scope='NASDAQ')), 1)
        self.assertEqual(resolve(self.db, 'TICKER', 'AAA', as_of='2026-01-01T23:59:59Z'), [])
        self.assertEqual(len(resolve(self.db, 'TICKER', 'AAA', as_of='2026-01-02T01:00:00+01:00')), 2)
        self.assertEqual(len(resolve(self.db, 'CIK', '0000000001', scope='SEC')), 1)
        with self.assertRaises(ValueError):
            resolve(self.db, 'CIK', '0000000001', as_of='2026-01-02')

    def test_incremental_and_rollback(self):
        before = self.legacy()
        first = migrate(self.db)
        issuer = resolve(self.db, 'CIK', '0000000001')
        rollback(self.db)
        rollback(self.db)
        self.assertEqual(before, self.legacy())
        self.assertEqual(first, migrate(self.db))
        self.assertEqual(issuer, resolve(self.db, 'CIK', '0000000001'))
        self.db.execute("INSERT INTO issuers VALUES ('0000000002','New',NULL,NULL,'2026-02-01')")
        self.assertEqual(migrate(self.db)['entity_registry'], 4)
        self.db.rollback()
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM issuers').fetchone()[0], 1)

    def test_failure_is_atomic(self):
        before = self.legacy()
        # Force an error after the pilot has started creating tables.
        self.db.execute('CREATE TABLE entity_issuer_links (wrong_column TEXT)')
        with self.assertRaises(sqlite3.OperationalError):
            migrate(self.db)
        self.assertEqual(before, self.legacy())
        self.assertIsNone(self.db.execute("SELECT name FROM sqlite_master WHERE name='entity_registry'").fetchone())


class EntityCommandTests(unittest.TestCase):
    def test_cli_migrate_resolve_and_rollback(self):
        import contextlib
        import io
        import json
        import tempfile
        from pathlib import Path
        from research.cli import main
        with tempfile.TemporaryDirectory() as directory:
            database = str(Path(directory) / 'research.sqlite3')
            for command in (['entity-migrate'], ['entity-resolve', 'TICKER', 'AAA'],
                            ['entity-rollback']):
                output = io.StringIO()
                with contextlib.redirect_stdout(output):
                    code = main(['--db', database, *command])
                self.assertEqual(code, 0)
                self.assertIsInstance(json.loads(output.getvalue()), dict)


class CanonicalInstrumentTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        self.addCleanup(self.db.close)
        self.db.execute("INSERT INTO issuers VALUES ('0000000001','Issuer',NULL,NULL,'2026-01-01')")
        self.db.execute("INSERT INTO listing_snapshots VALUES "
                        "('one','2026-01-02T00:00:00Z','n','o','sec','','')")
        self.db.execute("INSERT INTO securities(ticker,exchange,cik,security_type,classification,last_seen_snapshot_id) "
                        "VALUES ('AAA','NASDAQ','0000000001','unverified','review','one')")
        self.security_id = self.db.execute('SELECT security_id FROM securities').fetchone()[0]
        self.db.commit()
        migrate(self.db)
        self.issuer_id = self.db.execute('SELECT entity_id FROM entity_issuer_links WHERE cik=?',
                                         ('0000000001',)).fetchone()[0]
        self.id_evidence = 'https://example.org/official-security-record'
        self.review_time = '2026-02-01T12:00:00Z'

    def make_instrument(self, suffix='1'):
        return create_instrument(self.db, instrument_type='equity_share',
            instrument_id=f'00000000-0000-0000-0000-00000000000{suffix}',
            evidence_url=self.id_evidence, reviewer='Analyst', note='Reviewed official security record.',
            created_at='2026-01-03T00:00:00Z')

    def test_instruments_are_separate_and_legacy_rows_are_not_auto_linked(self):
        instrument = self.make_instrument()
        self.assertEqual(self.make_instrument(), instrument)
        with self.assertRaisesRegex(ValueError,'instrument_id_conflict'):
            create_instrument(self.db,instrument_type='bond',instrument_id=instrument,
                evidence_url='https://example.org/other-security',reviewer='Analyst',
                note='Conflicting identity.',created_at='2026-01-03T00:00:00Z')
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM instrument_listing_assignments').fetchone()[0], 0)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM instrument_issuer_assignments').fetchone()[0], 0)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM instrument_identifier_assignments').fetchone()[0], 0)
        self.assertEqual(self.db.execute('SELECT instrument_type FROM instrument_registry WHERE instrument_id=?',
                                         (instrument,)).fetchone()[0], 'equity_share')

    def test_dual_time_identifier_resolution_preserves_ambiguity(self):
        first, second = self.make_instrument('1'), self.make_instrument('2')
        kwargs = dict(scheme='FIGI', value='BBG000000001', level='share_class', scope='US',
            public_available_at='2025-01-01T00:00:00Z', first_known_at='2026-01-01T00:00:00Z',
            valid_from_status='open', valid_until_status='open',
            source='Official reference', evidence_url=self.id_evidence, reviewer='Analyst',
            reviewed_at=self.review_time, note='Matched share class with cited record.')
        assign_instrument_identifier(self.db, instrument_id=first, **kwargs)
        original_assignment=assign_instrument_identifier(self.db, instrument_id=first, **kwargs)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM instrument_identifier_assignments').fetchone()[0],1)
        self.assertEqual(original_assignment,assign_instrument_identifier(self.db, instrument_id=first, **kwargs))
        assign_instrument_identifier(self.db, instrument_id=second, **kwargs)
        self.assertEqual(resolve_instrument_identifier(self.db,'FIGI','BBG000000001',
            as_of_public='2025-12-31T23:59:59Z',as_of_known='2025-12-31T23:59:59Z',
            as_of_valid='2025-06-01T00:00:00Z'), [])
        self.assertEqual(resolve_instrument_identifier(self.db,'FIGI','BBG000000001',
            as_of_public='2025-12-31T23:59:59Z',as_of_known='2026-02-01T11:59:59.999999Z',
            as_of_valid='2025-06-01T00:00:00Z'), [])
        resolved=resolve_instrument_identifier(self.db,'FIGI','BBG000000001',
            as_of_public='2025-12-31T23:59:59Z',as_of_known=self.review_time,
            as_of_valid='2025-06-01T00:00:00Z',level='share_class')
        self.assertEqual({row['instrument_id'] for row in resolved},{first,second})
        self.assertEqual(len(resolved),2)
        assign_instrument_identifier(self.db,instrument_id=first,scheme='ISIN',value='US0000000001',
            level='instrument',scope='US',public_available_at='2025-02-01T00:00:00Z',
            first_known_at='2026-01-01T00:00:00Z',valid_from='2025-02-01T00:00:00Z',
            valid_until='2026-02-01T00:00:00Z',source='Official security record',
            evidence_url=self.id_evidence,reviewer='Analyst',reviewed_at=self.review_time,
            note='Confirmed ISIN with dated source evidence.')
        self.assertEqual(len(resolve_instrument_identifier(self.db,'ISIN','US0000000001',
            as_of_public='2025-06-01T00:00:00Z',as_of_known=self.review_time,
            as_of_valid='2025-06-01T00:00:00Z')),1)
        self.assertEqual(resolve_instrument_identifier(self.db,'ISIN','US0000000001',
            as_of_public='2026-02-01T00:00:00Z',as_of_known='2026-02-01T00:00:00Z',
            as_of_valid='2026-02-01T00:00:00Z'),[])
        # Valid time is independent: a late public/known cutoff can query the
        # relationship during its earlier effective interval.
        self.assertEqual(len(resolve_instrument_identifier(self.db,'ISIN','US0000000001',
            as_of_public='2026-03-01T00:00:00Z',as_of_known='2026-03-01T00:00:00Z',
            as_of_valid='2025-06-01T00:00:00Z')),1)

    def test_listing_identifier_and_relationships_require_reviewed_evidence(self):
        instrument=self.make_instrument()
        link_listing_instrument(self.db,security_id=self.security_id,instrument_id=instrument,
            public_available_at='2025-01-01T00:00:00Z',first_known_at='2026-01-01T00:00:00Z',
            source='Official listing record',evidence_url=self.id_evidence,reviewer='Analyst',
            reviewed_at=self.review_time,note='Filing explicitly connects this listing to the instrument.',
            valid_from='2025-01-01T00:00:00Z',valid_until_status='open')
        link_instrument_issuer(self.db,instrument_id=instrument,issuer_entity_id=self.issuer_id,
            public_available_at='2025-01-01T00:00:00Z',first_known_at='2026-01-01T00:00:00Z',
            source='Official issuer filing',evidence_url=self.id_evidence,reviewer='Analyst',
            reviewed_at=self.review_time,note='Filing explicitly identifies the issuer.',
            valid_from_status='open',valid_until_status='open')
        assign_listing_identifier(self.db,security_id=self.security_id,scheme='FIGI',value='BBG000000002',
            scope='NASDAQ',public_available_at='2025-01-01T00:00:00Z',first_known_at='2026-01-01T00:00:00Z',
            source='Official listing record',evidence_url=self.id_evidence,reviewer='Analyst',
            reviewed_at=self.review_time,note='Confirmed listing-level FIGI.',
            valid_from_status='open',valid_until_status='open')
        self.assertEqual(resolve_listing_identifier(self.db,'FIGI','BBG000000002',
            as_of_public='2025-06-01T00:00:00Z',as_of_known=self.review_time,
            as_of_valid='2025-06-01T00:00:00Z',scope='NASDAQ')[0]['security_id'],
            self.security_id)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM instrument_listing_assignments').fetchone()[0],1)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM instrument_issuer_assignments').fetchone()[0],1)
        self.assertEqual(resolve_listing_instruments(self.db,self.security_id,
            as_of_public='2024-12-31T23:59:59Z',as_of_known='2026-01-02T00:00:00Z',
            as_of_valid='2025-06-01T00:00:00Z'),[])
        self.assertEqual(resolve_listing_instruments(self.db,self.security_id,
            as_of_public='2025-06-01T00:00:00Z',as_of_known='2025-12-31T23:59:59Z',
            as_of_valid='2025-06-01T00:00:00Z'),[])
        self.assertEqual(resolve_listing_instruments(self.db,self.security_id,
            as_of_public='2025-06-01T00:00:00Z',as_of_known=self.review_time,
            as_of_valid='2025-06-01T00:00:00Z')[0]['instrument_id'],instrument)
        self.assertEqual(resolve_listing_instruments(self.db,self.security_id,
            as_of_public='2025-06-01T00:00:00Z',as_of_known='2026-02-01T11:59:59.999999Z',
            as_of_valid='2025-06-01T00:00:00Z'),[])
        issuers=resolve_instrument_issuers(self.db,instrument,
            as_of_public='2025-06-01T00:00:00Z',as_of_known=self.review_time,
            as_of_valid='2025-06-01T00:00:00Z')
        # The link predates the only local label (2026-01-01).
        self.assertEqual([(row['cik'],row['issuer_name']) for row in issuers],[('0000000001',None)])
        later=resolve_instrument_issuers(self.db,instrument,
            as_of_public=self.review_time,as_of_known=self.review_time,as_of_valid=self.review_time)
        self.assertEqual([(row['cik'],row['issuer_name']) for row in later],[('0000000001','Issuer')])

    def test_validation_and_rollback_preserve_legacy_data(self):
        instrument=self.make_instrument()
        with self.assertRaisesRegex(ValueError,'isin_must_identify_instrument'):
            assign_instrument_identifier(self.db,instrument_id=instrument,scheme='ISIN',value='US0000000001',
                level='composite',scope='US',public_available_at='2025-01-01T00:00:00Z',
                first_known_at='2025-01-02T00:00:00Z',source='src',evidence_url=self.id_evidence,
                reviewer='Analyst',reviewed_at=self.review_time,note='Bad level.')
        with self.assertRaisesRegex(ValueError,'https_evidence_required'):
            assign_listing_identifier(self.db,security_id=self.security_id,scheme='FIGI',value='BBG000000003',
                scope='NASDAQ',public_available_at='2025-01-01T00:00:00Z',first_known_at='2025-01-02T00:00:00Z',
                source='src',evidence_url='http://example.org/not-https',reviewer='Analyst',
                reviewed_at=self.review_time,note='Invalid evidence URL.')
        with self.assertRaisesRegex(ValueError,'timezone_required'):
            resolve_instrument_identifier(self.db,'ISIN','US0000000001',as_of_public='2026-01-01',
                                           as_of_known='2026-01-01T00:00:00Z',
                                           as_of_valid='2026-01-01T00:00:00Z')
        before=tuple(self.db.execute("SELECT ticker,exchange,cik FROM securities").fetchone())
        rollback(self.db)
        self.assertEqual(tuple(self.db.execute("SELECT ticker,exchange,cik FROM securities").fetchone()),before)
        self.assertIsNone(self.db.execute("SELECT name FROM sqlite_master WHERE name='instrument_registry'").fetchone())

    def test_unknown_validity_is_not_treated_as_open_ended(self):
        instrument=self.make_instrument()
        assignment = assign_instrument_identifier(self.db, instrument_id=instrument,
            scheme='FIGI', value='BBG000000099', level='instrument', scope='US',
            public_available_at='2025-01-01T00:00:00Z', first_known_at='2026-01-01T00:00:00Z',
            source='Official reference', evidence_url=self.id_evidence, reviewer='Analyst',
            reviewed_at=self.review_time, note='Effective interval not stated by source.')
        row=self.db.execute('SELECT valid_from_status,valid_until_status FROM instrument_identifier_assignments '
                            'WHERE assignment_id=?',(assignment,)).fetchone()
        self.assertEqual(tuple(row),('unknown','unknown'))
        self.assertEqual(resolve_instrument_identifier(self.db,'FIGI','BBG000000099',
            as_of_public='2026-02-01T00:00:00Z',as_of_known='2026-02-01T00:00:00Z',
            as_of_valid='2025-06-01T00:00:00Z'),[])
        with self.assertRaisesRegex(ValueError,'validity_date_status_mismatch'):
            assign_instrument_identifier(self.db, instrument_id=instrument, scheme='ISIN',
                value='US0000000999',level='instrument',scope='US',
                public_available_at='2025-01-01T00:00:00Z',first_known_at='2026-01-01T00:00:00Z',
                valid_from='2025-01-01T00:00:00Z',valid_from_status='unknown',
                source='Official reference',evidence_url=self.id_evidence,reviewer='Analyst',
                reviewed_at=self.review_time,note='Contradictory boundary metadata.')

    def test_migration_upgrades_legacy_assignment_boundaries_conservatively(self):
        old = sqlite3.connect(':memory:')
        old.row_factory = sqlite3.Row
        old.executescript(SCHEMA)
        old.executescript("""
            CREATE TABLE instrument_registry (
                instrument_id TEXT PRIMARY KEY, instrument_type TEXT NOT NULL,
                created_at TEXT NOT NULL, evidence_url TEXT NOT NULL,
                reviewer TEXT NOT NULL, review_note TEXT NOT NULL);
            CREATE TABLE instrument_identifier_assignments (
                assignment_id TEXT PRIMARY KEY,
                instrument_id TEXT NOT NULL REFERENCES instrument_registry(instrument_id),
                scheme TEXT NOT NULL, value TEXT NOT NULL, identifier_level TEXT NOT NULL,
                scope TEXT NOT NULL, valid_from TEXT, valid_until TEXT,
                public_available_at TEXT NOT NULL, first_known_at TEXT NOT NULL,
                source TEXT NOT NULL, evidence_url TEXT NOT NULL, reviewer TEXT NOT NULL,
                reviewed_at TEXT NOT NULL, review_note TEXT NOT NULL);
        """)
        old.execute("INSERT INTO instrument_registry VALUES (?,?,?,?,?,?)", (
            '00000000-0000-0000-0000-000000000021','equity_share','2026-01-01T00:00:00Z',
            'https://example.org/instrument','analyst','reviewed'))
        old.execute("INSERT INTO instrument_identifier_assignments VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (
            'legacy-assignment','00000000-0000-0000-0000-000000000021','FIGI','BBG000000021',
            'instrument','US',None,None,'2025-01-01T00:00:00+00:00','2026-01-01T00:00:00+00:00',
            'source','https://example.org/id','analyst','2026-01-01T00:00:00+00:00','reviewed'))
        old.execute("INSERT INTO instrument_identifier_assignments VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (
            'dated-legacy-assignment','00000000-0000-0000-0000-000000000021','ISIN','US0000000021',
            'instrument','US','2025-01-01T00:00:00+00:00','2027-01-01T00:00:00+00:00',
            '2025-01-01T00:00:00+00:00','2026-01-01T00:00:00+00:00',
            'source','https://example.org/id','analyst','2026-01-01T00:00:00+00:00','reviewed'))
        migrate(old)
        rows=old.execute('SELECT value,valid_from_status,valid_until_status FROM instrument_identifier_assignments ORDER BY value').fetchall()
        self.assertEqual([tuple(row) for row in rows],[('BBG000000021','unknown','unknown'),
                                                       ('US0000000021','known','known')])
        self.assertEqual(resolve_instrument_identifier(old,'FIGI','BBG000000021',
            as_of_public='2026-02-01T00:00:00Z',as_of_known='2026-02-01T00:00:00Z',
            as_of_valid='2026-02-01T00:00:00Z'),[])
        self.assertEqual(len(resolve_instrument_identifier(old,'ISIN','US0000000021',
            as_of_public='2026-02-01T00:00:00Z',as_of_known='2026-02-01T00:00:00Z',
            as_of_valid='2026-02-01T00:00:00Z')),1)
        for table in ('instrument_identifier_assignments','listing_identifier_assignments',
                      'instrument_listing_assignments','instrument_issuer_assignments'):
            columns={row['name'] for row in old.execute(f'PRAGMA table_info({table})')}
            self.assertTrue({'valid_from_status','valid_until_status'} <= columns)
        self.assertEqual(old.execute('PRAGMA foreign_key_check').fetchall(),[])
        old.close()

