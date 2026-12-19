import json
from pathlib import Path
import tempfile
import unittest
import zipfile

from research.bulk import import_bulk
from research.database import connect
from research.sec_issuers import seed, reconcile, verify_source_dates
from test_pipeline import meta, SUBMISSIONS, TICKERS
from test_research import fixture_facts


class IssuerTests(unittest.TestCase):
    def test_match_requires_unique_mapping_submission_and_usd_facts(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            db = connect(root / 'db')
            self.addCleanup(db.close)
            tickers = dict(TICKERS, bad=dict(TICKERS["2"], ticker="AAPL.B"))
            snapshot = seed(db, tickers, meta(tickers))
            self.assertEqual(2, db.execute('SELECT count(*) FROM listing_observations').fetchone()[0])
            for key, payload in [('sub', SUBMISSIONS), ('facts', fixture_facts())]:
                with zipfile.ZipFile(root / key, 'w') as archive:
                    archive.writestr('CIK0000320193.json', json.dumps(payload))
            import_bulk(db, root / 'sub', root / 'facts', as_of='2026-11-15')
            self.assertEqual((1, 1), reconcile(db, snapshot, '2026-11-15'))
            self.assertEqual(('AAPL', 'NASDAQ', 'sec_issuer'), tuple(db.execute(
                'SELECT ticker, exchange, classification FROM listing_observations').fetchone()))
            with self.assertRaises(ValueError):
                seed(db, tickers, meta(tickers))

    def test_missing_stale_or_future_sources_block_publication(self):
        verify_source_dates("2026-12-19", "2026-12-18", "2026-12-16")
        for value in [None, "2026-11-30", "2026-12-20", "2026-12-19"]:
            with self.assertRaises(ValueError):
                verify_source_dates("2026-12-19", "2026-12-18", value)
