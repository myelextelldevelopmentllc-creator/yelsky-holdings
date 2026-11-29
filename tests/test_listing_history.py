"""Synthetic point-in-time listing identity regressions; no provider calls."""
import sqlite3
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
import json

from research.database import SCHEMA
from research.listing_history import audit_symbol, listing_history, snapshot_as_of, main


class ListingHistoryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / 'history.sqlite3'
        self.db = sqlite3.connect(self.path)
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)
        for cik in ('0000000001', '0000000002'):
            self.db.execute("INSERT INTO issuers VALUES (?,?,NULL,NULL,'2026-01-01')", (cik, cik))
        for sid, date in [('s1','2026-01-01T01:00:00+01:00'),
                          ('s2','2026-01-02T00:00:00Z'),
                          ('s3','2026-01-03T00:00:00Z'),
                          ('s4','2026-01-04T00:00:00Z')]:
            self.db.execute("INSERT INTO listing_snapshots VALUES (?,?,?,?,?,?,?)",
                            (sid,date,'n-'+sid,'o-'+sid,'sec-'+sid,'',''))
        for sid, venue, name, cik in [('s1','NASDAQ','Old issuer','0000000001'),
                                      ('s1','NYSE','Separate venue','0000000001'),
                                      ('s2','NYSE','Separate venue','0000000001'),
                                      ('s3','NASDAQ','New issuer','0000000002'),
                                      ('s4','NASDAQ','New issuer',None)]:
            self.db.execute("INSERT INTO listing_observations VALUES (?,?,?,?,?,?,?,?,?,?)",
                            (sid,'AAA',venue,name,'N','N','review','',cik,'fixture'))
        self.db.commit()

    def test_cutoff_and_venue_separation(self):
        result = audit_symbol(self.db, as_of='2026-01-02T00:00:00Z', ticker=' aaa ')
        self.assertTrue(result['multiple_observed_slots'])
        self.assertEqual(result['instrument_resolution'], 'unresolved')
        nasdaq, nyse = result['slots']
        self.assertEqual([nasdaq['exchange'], nyse['exchange']], ['NASDAQ','NYSE'])
        self.assertEqual(nasdaq['observed_ciks'], ['0000000001'])
        self.assertEqual(nasdaq['review_flags'], ['not_observed_in_latest_snapshot'])
        self.assertEqual([x['status'] for x in nasdaq['timeline']], ['present','not_observed'])
        self.assertEqual(nyse['review_flags'], [])
        self.assertEqual(result['snapshot_count'], 2)

    def test_conflicts_gaps_missing_identity_and_provenance(self):
        result = audit_symbol(self.db, as_of='2026-01-04T01:00:00+01:00',
                              ticker='AAA', exchange='nasdaq')
        slot = result['slots'][0]
        self.assertEqual(result['slot_count'], 1)
        self.assertEqual(slot['observed_ciks'], ['0000000001','0000000002'])
        self.assertEqual(set(slot['review_flags']), {'conflicting_observed_ciks',
                         'security_name_changed','missing_cik','reappeared_after_snapshot_gap'})
        self.assertIsNone(slot['timeline'][1]['observation'])
        self.assertEqual(slot['timeline'][2]['source_hashes']['nasdaq'], 'n-s3')
        self.assertEqual(slot['timeline'][2]['sec_snapshot_id'], 'sec-s3')

    def test_empty_and_invalid_queries(self):
        self.assertEqual(audit_symbol(self.db, as_of='2026-01-04T00:00:00Z',
                                      ticker='unknown')['slots'], [])
        with self.assertRaises(LookupError):
            audit_symbol(self.db, as_of='2025-12-31T23:59:59Z', ticker='AAA')
        with self.assertRaises(ValueError):
            audit_symbol(self.db, as_of='2026-01-04', ticker='AAA')
        with self.assertRaises(ValueError):
            audit_symbol(self.db, as_of='2026-01-04T00:00:00Z', ticker=' ')

    def test_existing_readers_and_cli_do_not_modify_database(self):
        cutoff = '2026-01-03T00:00:00Z'
        self.assertEqual(snapshot_as_of(self.db, cutoff)['snapshot_id'], 's3')
        self.assertEqual(listing_history(self.db, as_of=cutoff, ticker='AAA',
                                         exchange='NASDAQ')['observation_count'], 2)
        before = self.path.read_bytes()
        with redirect_stdout(StringIO()) as output:
            self.assertEqual(main(['--db',str(self.path),'--as-of',cutoff,
                                   '--audit-symbol','--ticker','AAA']), 0)
        self.assertEqual(json.loads(output.getvalue())['slot_count'], 2)
        self.assertEqual(before, self.path.read_bytes())
        missing = self.path.parent / 'missing.sqlite3'
        with redirect_stderr(StringIO()), self.assertRaises(SystemExit):
            main(['--db',str(missing),'--as-of',cutoff])
        self.assertFalse(missing.exists())


if __name__ == '__main__':
    unittest.main()
