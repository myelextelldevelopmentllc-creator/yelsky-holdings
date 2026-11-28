import sqlite3
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from research.gscpi_pilot import POLICY, fetch_pilot, parse_csv, status, store_snapshot
from research.provider_control import ProviderBlocked

NOW = datetime(2026, 11, 28, tzinfo=timezone.utc)
FIXTURE = b'Date,01-Oct-2026,01-Nov-2026\n01-Jan-2026,1.0,1.1\n01-Feb-2026,#N/A,1.2\n'


class FakeResponse:
    headers = {'Content-Type': 'text/csv; charset=utf-8'}
    def __init__(self, body, code=200): self.body, self.code = body, code
    def getcode(self): return self.code
    def read(self, size): return self.body[:size]
    def __enter__(self): return self
    def __exit__(self, *args): pass


class GscpiPilotTests(unittest.TestCase):
    def test_vintages_are_preserved_and_missing_values_skipped(self):
        result = parse_csv(FIXTURE, retrieved_at=datetime.now(timezone.utc).isoformat())
        self.assertEqual(result['latest_vintage'], '2026-11-01')
        self.assertEqual(len(result['rows']), 3)
        self.assertEqual(len(result['latest_rows']), 2)
        self.assertEqual(result['latest_rows'][-1]['value'], 1.2)

    def test_rejects_duplicate_vintages_rows_and_nonfinite_values(self):
        for payload, reason in [
            (b'Date,01-Oct-2026,01-Oct-2026\n01-Jan-2026,1,2\n', 'duplicate_vintage'),
            (b'Date,01-Oct-2026\n01-Jan-2026,1\n01-Jan-2026,2\n', 'duplicate_observation'),
            (b'Date,01-Oct-2026\n01-Jan-2026,NaN\n', 'invalid_value')]:
            with self.subTest(reason=reason), self.assertRaisesRegex(ValueError, reason):
                parse_csv(payload, retrieved_at=NOW.isoformat())

    def test_fetch_reserves_once_then_parses_response(self):
        db = sqlite3.connect(':memory:')
        opener = lambda request, timeout: FakeResponse(FIXTURE)
        result = fetch_pilot(db, opener=opener, clock=lambda: NOW)
        self.assertEqual(result['latest_vintage'], '2026-11-01')
        self.assertEqual(db.execute('SELECT used FROM provider_request_budget').fetchone()[0], 1)
        with self.assertRaisesRegex(ProviderBlocked, 'daily_budget_exhausted'):
            fetch_pilot(db, opener=opener, clock=lambda: NOW)
        db.close()

    def test_private_snapshot_round_trip(self):
        result = parse_csv(FIXTURE, retrieved_at=datetime.now(timezone.utc).isoformat())
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'cache.json'
            db = sqlite3.connect(':memory:')
            store_snapshot(db, result, path)
            health = status(db, path)
            self.assertEqual(health['status'], 'available')
            self.assertEqual(health['latest_value'], 1.2)
            self.assertEqual(health['vintage_observations'], 3)
            db.close()

    def test_cache_status_turns_stale_at_registry_age_limit(self):
        from datetime import timedelta
        retrieved = (datetime.now(timezone.utc) - timedelta(days=8)).isoformat()
        snapshot = parse_csv(FIXTURE, retrieved_at=retrieved)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'cache.json'
            db = sqlite3.connect(':memory:')
            store_snapshot(db, snapshot, path)
            self.assertEqual(status(db, path)['status'], 'stale')
            db.close()


if __name__ == '__main__':
    unittest.main()
