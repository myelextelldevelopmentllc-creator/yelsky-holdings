"""World Bank pilot stays offline in tests and by default."""
from datetime import datetime, timedelta, timezone
import io
import json
import sqlite3
import unittest

from research.world_bank_pilot import POLICY, normalize, run_pilot

NOW = datetime(2026, 11, 28, tzinfo=timezone.utc)
SAMPLE = [{'page': 1, 'pages': 1, 'lastupdated': '2026-11-20'}, [
    {'countryiso3code': 'USA', 'indicator': {'id': 'SP.POP.TOTL'},
     'date': '2025', 'value': 340000000},
    {'countryiso3code': 'USA', 'indicator': {'id': 'SP.POP.TOTL'},
     'date': '2026', 'value': None}]]


class Response:
    headers = {'Content-Type': 'application/json'}

    def __init__(self, body):
        self.body = io.BytesIO(body)

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.body.close()

    def getcode(self):
        return 200

    def read(self, size):
        return self.body.read(size)


class PilotTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)

    def test_default_blocked_before_request(self):
        self.assertEqual(run_pilot(self.db, opener=lambda *a, **k: self.fail('network'))['status'], 'blocked')

    def test_sample_cannot_extend_its_expiry(self):
        from dataclasses import replace
        from research.world_bank_pilot import sample_policy
        sample = sample_policy()
        for policy in (sample, replace(sample, expires_at=sample.expires_at + timedelta(days=2))):
            result = run_pilot(self.db, policy=policy, clock=lambda: sample.expires_at,
                               opener=lambda *a, **k: self.fail('network'))
            self.assertEqual(result['status'], 'blocked')

    def test_shared_meter_never_extends_scoped_review(self):
        from research.provider_control import SharedBudget
        from research.world_bank_pilot import sample_policy
        from tempfile import TemporaryDirectory
        from contextlib import closing
        policy = sample_policy()
        with TemporaryDirectory() as folder, closing(sqlite3.connect(folder+'/ledger.db')) as meter:
            group = SharedBudget(meter, 'official-series', 3)
            result = run_pilot(self.db, policy=policy, shared_budget=group, clock=lambda: policy.expires_at,
                               opener=lambda *a, **k: self.fail('expired review'))
            self.assertEqual(result['reason'], 'review_expired')
            self.assertFalse(meter.execute('SELECT name FROM sqlite_master').fetchall())

    def test_synthetic_sample_and_missing_value(self):
        from research.world_bank_pilot import sample_policy
        policy = sample_policy()
        self.assertEqual(policy.max_page_size, 10)
        def one_page(request, timeout):
            self.assertTrue(request.full_url.endswith('?format=json&page=1&per_page=10'))
            return Response(json.dumps(SAMPLE).encode())

        result = run_pilot(self.db, policy=policy,
                           opener=one_page,
                           clock=lambda: NOW)
        self.assertEqual(result['status'], 'available')
        self.assertEqual([r['status'] for r in result['rows']], ['available', 'missing'])
        self.assertEqual(result['rows'][0]['unit'], 'persons')
        self.assertEqual(result['rows'][0]['source_last_updated'], '2026-11-20')

    def test_pilot_cache_and_status(self):
        from research.world_bank_pilot import refresh_pilot, pilot_status
        from pathlib import Path
        import tempfile
        from research.world_bank_pilot import sample_policy
        policy = sample_policy()
        payload = [{'page': 1, 'pages': 1, 'lastupdated': '2026-11-20'}, SAMPLE[1]]
        with tempfile.TemporaryDirectory() as directory:
            cache = Path(directory) / 'wb.json'
            result = refresh_pilot(self.db, cache, policy=policy,
                                   opener=lambda *a, **k: Response(json.dumps(payload).encode()),
                                   clock=lambda: NOW)
            self.assertEqual(result['status'], 'available')
            health = pilot_status(self.db, cache, now=NOW)
            self.assertEqual(health['cached_rows'], 2)
            self.assertEqual(health['latest_period'], '2026')
            self.assertEqual(health['status'], 'available')
            self.assertEqual(health['pages_total'], 1)
            self.assertEqual(result['pages_total'], 1)

    def test_invalid_numbers_metadata_and_absent_value(self):
        for value in (float('inf'), float('-inf'), float('nan'), True):
            bad = json.loads(json.dumps(SAMPLE))
            bad[1][0]['value'] = value
            with self.subTest(value=value), self.assertRaises(ValueError):
                normalize({'data': bad}, retrieved_at=NOW.isoformat())
        for page in (True, None, 1.5, 'invalid'):
            bad = json.loads(json.dumps(SAMPLE))
            bad[0]['page'] = page
            with self.assertRaises(ValueError):
                normalize({'data': bad}, retrieved_at=NOW.isoformat())
        bad = json.loads(json.dumps(SAMPLE))
        del bad[1][0]['value']
        with self.assertRaises(ValueError):
            normalize({'data': bad}, retrieved_at=NOW.isoformat())

    def test_mismatch_fails_without_impacting_other_data(self):
        bad = json.loads(json.dumps(SAMPLE))
        bad[1][0]['indicator']['id'] = 'OTHER'
        with self.assertRaisesRegex(ValueError, 'schema_mismatch'):
            normalize({'data': bad}, retrieved_at=NOW.isoformat())
        from dataclasses import replace
        from research.world_bank_pilot import sample_policy
        self.assertEqual(run_pilot(self.db, policy=replace(sample_policy(), url='https://evil.invalid'))['status'], 'blocked')


if __name__ == '__main__':
    unittest.main()
