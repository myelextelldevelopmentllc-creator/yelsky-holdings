"""World Bank pilot stays offline in tests and by default."""
from dataclasses import replace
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

    def test_synthetic_sample_and_missing_value(self):
        policy = replace(POLICY, enabled=True, free_access_verified=True,
                         rights_evidence='test decision only', expires_at=NOW+timedelta(days=1))
        result = run_pilot(self.db, policy=policy,
                           opener=lambda *a, **k: Response(json.dumps(SAMPLE).encode()),
                           clock=lambda: NOW)
        self.assertEqual(result['status'], 'available')
        self.assertEqual([r['status'] for r in result['rows']], ['available', 'missing'])
        self.assertEqual(result['rows'][0]['unit'], 'persons')
        self.assertEqual(result['rows'][0]['source_last_updated'], '2026-11-20')

    def test_mismatch_fails_without_impacting_other_data(self):
        bad = json.loads(json.dumps(SAMPLE))
        bad[1][0]['indicator']['id'] = 'OTHER'
        with self.assertRaisesRegex(ValueError, 'schema_mismatch'):
            normalize({'data': bad}, retrieved_at=NOW.isoformat())
        self.assertEqual(run_pilot(self.db, policy=replace(POLICY, url='https://evil.invalid'))['status'], 'blocked')


if __name__ == '__main__':
    unittest.main()
