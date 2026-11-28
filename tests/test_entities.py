"""Identity pilot regressions for legacy data, ambiguity and transaction safety."""
import sqlite3
import unittest
from research.database import SCHEMA
from research.entities import migrate, resolve, rollback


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
