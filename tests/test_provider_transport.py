"""Synthetic transport checks; never contact a provider."""
from datetime import datetime, timedelta, timezone
import io
import sqlite3
import unittest
from urllib.error import HTTPError

from research.provider_control import EndpointPolicy, ProviderBlocked
from research.provider_transport import RequestReview, TransportFailure, fetch_json

NOW = datetime(2026, 11, 28, tzinfo=timezone.utc)
POLICY = EndpointPolicy('pilot-v1', 'Fixture', 'https://example.invalid/data',
                        'internal_research', 'review record', NOW + timedelta(days=1),
                        2, True, True)
REVIEW = RequestReview('pilot-v1', 'Fixture', 'review-1', ('year',), 64, 2, 2)


class Response:
    headers = {'Content-Type': 'application/json; charset=utf-8'}

    def __init__(self, body=b'{"value": 1}', status=200):
        self.body = io.BytesIO(body)
        self.status = status

    def __enter__(self):
        return self

    def __exit__(self, *args):
        self.body.close()

    def getcode(self):
        return self.status

    def read(self, size):
        return self.body.read(size)


class TransportTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)

    def fetch(self, opener, **kwargs):
        return fetch_json(self.db, POLICY, REVIEW, source_names={'Fixture'},
                          opener=opener, clock=lambda: NOW, pause=lambda _: None, **kwargs)

    def used(self):
        try:
            return self.db.execute('SELECT used FROM provider_request_budget').fetchone()[0]
        except sqlite3.OperationalError:
            return 0

    def test_review_and_query_denials_before_reservation(self):
        for kwargs in ({'query': {'token': 'private'}},
                       {'query': {'year': '2026\nInjected'}}):
            with self.assertRaisesRegex(ProviderBlocked, 'query_not_reviewed'):
                self.fetch(lambda *a, **k: None, **kwargs)
        with self.assertRaisesRegex(ProviderBlocked, 'unreviewed_source'):
            fetch_json(self.db, POLICY, REVIEW, source_names=set())
        self.assertEqual(self.used(), 0)

    def test_success_and_provenance(self):
        calls = []
        def open_fixture(request, timeout):
            calls.append((request.full_url, timeout))
            return Response()
        result = self.fetch(open_fixture, query={'year': '2026'})
        self.assertEqual(result['data'], {'value': 1})
        self.assertEqual(result['review_version'], 'review-1')
        self.assertEqual(calls, [('https://example.invalid/data?year=2026', 2)])
        self.assertEqual(self.used(), 1)

    def test_failures_are_charged_and_diagnostics_safe(self):
        def fail(request, timeout):
            raise HTTPError(request.full_url + '?secret=private', 302, 'private', {}, None)
        with self.assertRaises(TransportFailure) as raised:
            self.fetch(fail)
        self.assertNotIn('private', str(raised.exception))
        self.assertEqual(self.used(), 2)
        with self.assertRaisesRegex(ProviderBlocked, 'daily_budget_exhausted'):
            self.fetch(lambda *a, **k: Response())

    def test_oversize_and_invalid_json(self):
        with self.assertRaisesRegex(TransportFailure, 'response_too_large'):
            self.fetch(lambda *a, **k: Response(b'x' * 65))
        self.db.close()
        self.db = sqlite3.connect(':memory:')
        with self.assertRaisesRegex(TransportFailure, 'request_failed'):
            self.fetch(lambda *a, **k: Response(b'{'))
        self.assertEqual(self.used(), 2)


if __name__ == '__main__':
    unittest.main()
