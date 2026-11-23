import io
import json
import tempfile
import unittest
from pathlib import Path
from urllib.error import HTTPError
from research.fmp import fetch_caps, market_cap_api_key
from research.fmp_client import fmp_request, category


class FmpPaymentRequiredTests(unittest.TestCase):
    def test_market_cap_endpoint_is_opt_in(self):
        self.assertEqual(market_cap_api_key({'FMP_API_KEY': 'secret'}), '')
        self.assertEqual(market_cap_api_key({'FMP_API_KEY': 'secret',
                                             'FMP_MARKET_CAPS_ENABLED': 'true'}), 'secret')
        self.assertEqual(market_cap_api_key({'FMP_API_KEY': 'secret',
                                             'FMP_MARKET_CAPS_ENABLED': 'false'}), '')

    def test_http_status_wins_over_ambiguous_error_text(self):
        self.assertEqual(category('Limit reach: upgrade plan', 402), 'access_denied')
        self.assertEqual(category('Limit reach', 429), 'rate_limited')

    def test_plain_text_message_is_useful_and_redacted(self):
        secret = 'TEST_SECRET_NOT_REAL'
        def opener(request, **kwargs):
            raise HTTPError(request.full_url, 402, 'Payment required', {},
                            io.BytesIO(('Premium coverage requires a subscription '+secret+' https://example.org/?apikey='+secret).encode()))
        _, diagnostic = fmp_request(secret, 'market-capitalization-batch', {}, opener=opener)
        self.assertEqual(diagnostic['status'], 'access_denied')
        self.assertIn('Premium coverage', diagnostic['message'])
        self.assertNotIn(secret, json.dumps(diagnostic))
        self.assertNotIn('https://', diagnostic['message'])

    def test_stop_at_first_402_preserves_completed_batch(self):
        from urllib.parse import urlparse, parse_qs
        symbols = [f'TEST{i:03}' for i in range(150)]
        calls = []
        def opener(request, **kwargs):
            calls.append(request)
            if len(calls) == 2:
                raise HTTPError(request.full_url, 402, 'Payment required', {}, io.BytesIO(b'Premium query'))
            query = parse_qs(urlparse(request.full_url).query)
            return io.BytesIO(json.dumps([{'symbol':s,'date':'2026-11-17','marketCap':100}
                                         for s in query['symbols'][0].split(',')]).encode())
        with tempfile.TemporaryDirectory() as tmp:
            result = fetch_caps('TEST_SECRET_NOT_REAL', symbols, Path(tmp)/'caps.json',
                                as_of='2026-11-17', opener=opener, sleep=lambda n:None)
        self.assertEqual(len(calls), 2)
        self.assertEqual(len(result['prices']), 50)
        self.assertEqual(result['status'], 'partial')
        self.assertEqual(result['provider_status'], 'access_denied')
        self.assertEqual(result['diagnostics'][0]['http_status'], 402)
