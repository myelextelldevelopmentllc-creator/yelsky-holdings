"""No live requests: verify policy denial and durable quota accounting."""
from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from pathlib import Path
import sqlite3
import tempfile
import unittest

from research.provider_control import EndpointPolicy, ProviderBlocked, load_endpoint_policy, reserve_request

NOW = datetime(2026, 11, 28, tzinfo=timezone.utc)
POLICY = EndpointPolicy('fixture-v1', 'Synthetic', 'https://example.invalid/data',
                        'internal_research', 'fixture rights decision',
                        NOW + timedelta(days=2), 2, True, True)


class ProviderControlTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)

    def reserve(self, policy=POLICY, **kwargs):
        return reserve_request(self.db, policy, **dict(
            {'url': POLICY.url, 'purpose': POLICY.purpose, 'now': NOW}, **kwargs))

    def test_default_and_unverified_policies_never_reserve(self):
        for policy, reason in [
            (replace(POLICY, enabled=False), 'disabled'),
            (replace(POLICY, free_access_verified=False), 'free_access_unverified'),
            (replace(POLICY, rights_evidence=''), 'incomplete_policy'),
            (replace(POLICY, expires_at=NOW), 'review_expired'),
            (replace(POLICY, daily_requests=0), 'invalid_budget'),
            (replace(POLICY, daily_requests=True), 'invalid_budget')]:
            with self.subTest(reason=reason), self.assertRaisesRegex(ProviderBlocked, reason):
                self.reserve(policy)
        self.assertEqual(self.db.execute('SELECT name FROM sqlite_master').fetchall(), [])

    def test_keyless_pilot_policy_is_loaded_from_authoritative_registries(self):
        policy = load_endpoint_policy('nyfed-gscpi-v1')
        self.assertEqual(policy.source, 'New York Fed GSCPI')
        self.assertEqual(policy.url, 'https://www.newyorkfed.org/medialibrary/research/interactives/data/gscpi/gscpi_interactive_data.csv')
        self.assertTrue(policy.enabled)
        self.assertTrue(policy.free_access_verified)
        self.assertEqual(policy.daily_requests, 1)
        self.assertEqual(policy.max_bytes, 2_000_000)
        self.assertEqual(policy.timeout_seconds, 8)
        self.assertEqual(policy.max_cache_age_hours, 168)

    def test_openfigi_post_policy_stays_pending_and_unloadable(self):
        with self.assertRaisesRegex(ProviderBlocked, 'review_not_approved'):
            load_endpoint_policy('openfigi-v3-mapping-pilot')

    def test_unregistered_policy_fails_closed(self):
        with self.assertRaisesRegex(ProviderBlocked, 'policy_not_registered'):
            load_endpoint_policy('missing-policy')

    def test_exact_endpoint_purpose_method_and_safe_diagnostics(self):
        for kwargs in [
            {'url': 'https://example.invalid/data/extra'},
            {'url': POLICY.url + '?api_key=DO_NOT_LOG'},
            {'url': 'https://example.invalid.evil/data'},
            {'method': 'POST'}, {'purpose': 'redistribution'}]:
            with self.subTest(kwargs=kwargs), self.assertRaises(ProviderBlocked) as raised:
                self.reserve(**kwargs)
            self.assertNotIn('DO_NOT_LOG', str(raised.exception))
        for url in ['http://example.invalid/data', 'https://secret@example.invalid/data',
                    POLICY.url+'#fragment', POLICY.url+'?key=secret']:
            with self.assertRaisesRegex(ProviderBlocked, 'endpoint_not_allowed'):
                self.reserve(replace(POLICY, url=url), url=url)

    def test_post_reservation_requires_a_digest_and_stores_no_payload(self):
        post_policy = replace(POLICY, method='POST')
        with self.assertRaisesRegex(ProviderBlocked, 'request_hash_required'):
            reserve_request(self.db, post_policy, url=post_policy.url,
                            purpose=post_policy.purpose, method='POST', now=NOW)
        digest = 'a' * 64
        result = reserve_request(self.db, post_policy, url=post_policy.url,
                                 purpose=post_policy.purpose, method='POST',
                                 request_hash=digest, now=NOW)
        self.assertEqual(result['used'], 1)
        self.assertEqual(self.db.execute(
            'SELECT method, request_hash FROM provider_request_audit').fetchone(),
            ('POST', digest))
        self.assertEqual(self.db.execute(
            'SELECT sql FROM sqlite_master WHERE name="provider_request_audit"').fetchone()[0]
            .count('payload'), 0)

    def test_budget_counts_failures_and_resets_on_utc_day(self):
        self.assertEqual(self.reserve()['remaining'], 1)
        # A failed upstream request must not refund the committed reservation.
        self.db.rollback()
        self.assertEqual(self.reserve()['remaining'], 0)
        with self.assertRaisesRegex(ProviderBlocked, 'daily_budget_exhausted'):
            self.reserve()
        self.assertEqual(self.reserve(now=NOW + timedelta(days=1))['remaining'], 1)
        with self.assertRaisesRegex(ProviderBlocked, 'timezone_required'):
            self.reserve(now=NOW.replace(tzinfo=None))

    def test_does_not_commit_caller_transactions(self):
        self.db.execute('CREATE TABLE caller(value)')
        self.db.execute('INSERT INTO caller VALUES (1)')
        with self.assertRaisesRegex(ProviderBlocked, 'dedicated_connection_required'):
            self.reserve()
        self.db.rollback()
        self.assertEqual(self.db.execute('SELECT * FROM caller').fetchall(), [])

    def test_concurrent_connections_share_persistent_budget(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory)/'budget.db'
            def attempt(_):
                db = sqlite3.connect(path, timeout=10)
                try:
                    reserve_request(db, POLICY, url=POLICY.url, purpose=POLICY.purpose, now=NOW)
                    return 'reserved'
                except ProviderBlocked as error:
                    return str(error)
                finally:
                    db.close()
            with ThreadPoolExecutor(max_workers=6) as pool:
                results = list(pool.map(attempt, range(10)))
            self.assertEqual(results.count('reserved'), 2)
            self.assertEqual(results.count('daily_budget_exhausted'), 8)
            self.assertEqual(attempt(None), 'daily_budget_exhausted')
