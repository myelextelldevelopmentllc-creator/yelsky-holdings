"""Selected-company history stays dated, bounded, and explicitly provisional."""
import io
import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from research.massive_history import fetch_history, normalize_bars


class MassiveHistoryTests(unittest.TestCase):
    def test_normalize_and_fetch_without_exposing_key(self):
        values = {'results': [
            {'t': 1794950400000, 'c': 101.5},
            {'t': 1795036800000, 'c': 102.0},
            {'t': 1795123200000, 'c': -4},
        ]}
        def opener(request, timeout):
            self.assertIn('Bearer PRIVATE_TEST_KEY', request.get_header('Authorization'))
            self.assertIn('adjusted=true', request.full_url)
            return io.BytesIO(json.dumps(values).encode())
        with tempfile.TemporaryDirectory() as temporary:
            path = Path(temporary) / 'history.json'
            result = fetch_history('PRIVATE_TEST_KEY', path, ['TEST'], as_of='2026-11-21', opener=opener)
            self.assertEqual(result['status'], 'available')
            self.assertEqual(len(result['series']['TEST']['points']), 2)
            self.assertFalse(result['series']['TEST']['verified'])
            self.assertNotIn('PRIVATE_TEST_KEY', path.read_text())
    def test_bad_history_is_withheld(self):
        with self.assertRaises(ValueError):
            normalize_bars({'results': [{'t': 1794950400000, 'c': 0}]}, 'TEST', '2026-11-21')
