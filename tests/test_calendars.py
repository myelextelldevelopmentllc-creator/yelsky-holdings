import io
import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
from research.calendars import normalize_calendar
from research.fmp_research import fetch_research


class CalendarTests(unittest.TestCase):
    now = datetime(2026, 11, 20, 12, tzinfo=timezone.utc)

    def test_future_actuals_and_missing_dividend(self):
        events = normalize_calendar('economic-calendar', [
            {'date': '2026-11-21 08:30:00', 'event': 'Inflation', 'country': 'US', 'actual': 4, 'estimate': 3},
            {'date': 'invalid', 'event': 'Bad'},
        ], self.now, 'secret')
        self.assertEqual(len(events), 1)
        self.assertIsNone(events[0]['actual'])
        dividend = normalize_calendar('dividends-calendar', [
            {'date': '2026-11-21', 'symbol': 'AAPL', 'paymentDate': '2026-12-01'},
        ], self.now, 'secret')[0]
        self.assertIsNone(dividend['dividend'])
        self.assertEqual(dividend['paymentDate'], '2026-12-01')

    def test_fetch_and_cache_additional_calendars(self):
        def opener(request, **kwargs):
            endpoint = urlparse(request.full_url).path.split('/')[-1]
            rows = {
                'economic-calendar': [{'date': '2026-11-21', 'event': 'GDP'}],
                'dividends-calendar': [{'date': '2026-11-21', 'symbol': 'AAPL', 'dividend': .25}],
            }.get(endpoint, [])
            return io.BytesIO(json.dumps(rows).encode())
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'research.json'
            result = fetch_research('secret', path, symbols=[], now=self.now, opener=opener,
                                    sleep=lambda _: None, include_calendars=True)
            self.assertEqual(result['requests'], 3)
            self.assertEqual(result['additional_calendars']['economic-calendar']['status'], 'available')
            again = fetch_research('secret', path, symbols=[], now=self.now, opener=opener,
                                   sleep=lambda _: None, include_calendars=True)
            self.assertEqual(again['requests'], 0)
