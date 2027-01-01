"""Synthetic transport checks; never contact a provider."""
from datetime import datetime, timedelta, timezone
from dataclasses import replace
from tempfile import TemporaryDirectory
import io
import sqlite3
import unittest
from urllib.error import HTTPError

from research.provider_control import EndpointPolicy, ProviderBlocked
from research.provider_transport import RequestReview, TransportFailure, fetch_json

NOW = datetime(2026, 11, 28, tzinfo=timezone.utc)
POLICY = EndpointPolicy('pilot-v1', 'Fixture', 'https://example.invalid/data',
                        'internal_research', 'review record', NOW + timedelta(days=1),
                        2, True, True, allowed_query_parameters=("year",))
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

    def test_policy_limits_win_over_request_review(self):
        policy = replace(POLICY, max_bytes=12, timeout_seconds=1)
        review = replace(REVIEW, query_keys=("year", "extra"))
        calls = []

        def reply(request, timeout):
            calls.append(timeout)
            return Response(b'{"large":1234}')

        def request(**kwargs):
            return fetch_json(self.db, policy, review, source_names={'Fixture'},
                              opener=reply, clock=lambda: NOW, **kwargs)

        with self.assertRaisesRegex(ProviderBlocked, 'query_not_reviewed'):
            request(query={'extra': '1'})
        self.assertEqual(self.used(), 0)
        with self.assertRaisesRegex(TransportFailure, 'response_too_large'):
            request(query={'year': '2026'})
        self.assertEqual(calls, [1])
        self.assertEqual(self.used(), 1)

    def test_page_size_must_be_a_reviewed_positive_integer(self):
        for name in ('per_page', 'page[size]'):
            policy = replace(POLICY, max_page_size=10, allowed_query_parameters=(name,))
            review = replace(REVIEW, query_keys=(name,))
            for value in ('0', '-1', '+2', '01', '2.0', '11', ' 2', '３', '1e2'):
                with self.subTest(key=name, value=value), self.assertRaisesRegex(
                        ProviderBlocked, 'invalid_page_size'):
                    fetch_json(self.db, policy, review, query={name: value},
                               source_names={'Fixture'}, opener=lambda *a, **k: self.fail('dispatch'),
                               clock=lambda: NOW)
            fetch_json(self.db, policy, review, query={name: '10'}, source_names={'Fixture'},
                       opener=lambda *a, **k: Response(), clock=lambda: NOW)
        self.assertEqual(self.used(), 2)

    def test_no_implicit_query_permission_or_invalid_limits(self):
        for limits in (dict(allowed_query_parameters=()), dict(allowed_query_parameters='year'),
                       dict(max_bytes=True), dict(max_bytes=0), dict(timeout_seconds=False),
                       dict(timeout_seconds=float('nan'))):
            with self.subTest(limits=limits), self.assertRaises(ProviderBlocked):
                fetch_json(self.db, replace(POLICY, **limits), REVIEW, query={'year': '2026'},
                           opener=lambda *a, **k: self.fail("dispatch"), source_names={'Fixture'},
                           clock=lambda: NOW)
        self.assertEqual(self.used(), 0)

    def test_conflicting_keys_and_nonfinite_numbers_are_not_retried(self):
        for body in (b'{"rows":[{"x":1,"x":2}]}', b'{"x":NaN}', b'[Infinity]', b'[1e400]'):
            with self.subTest(body=body), sqlite3.connect(':memory:') as db:
                self.addCleanup(db.close)
                with self.assertRaisesRegex(TransportFailure, 'invalid_json'):
                    fetch_json(db, POLICY, REVIEW, opener=lambda *a, **k: Response(body),
                               clock=lambda: NOW, source_names={'Fixture'},
                               pause=lambda _: self.fail('retry'))
                self.assertEqual(db.execute('SELECT used FROM provider_request_budget').fetchone(), (1,))

    def test_throttle_shared_between_connections_without_charging_denials(self):
        for header, seconds in [('120', 120), ('Sat, 28 Nov 2026 00:02:00 GMT', 120),
                                ('unknown', 60), (None, 60)]:
            with self.subTest(header=header), TemporaryDirectory() as folder:
                path = folder + '/budget.sqlite'
                first = sqlite3.connect(path)
                second = sqlite3.connect(path)
                self.addCleanup(first.close)
                self.addCleanup(second.close)

                def limited(request, timeout):
                    headers = {} if header is None else {'Retry-After': header}
                    raise HTTPError(request.full_url, 429, 'hidden', headers, None)

                def attempt(db, when, opener):
                    return fetch_json(db, POLICY, REVIEW, opener=opener, source_names={'Fixture'},
                                      clock=lambda: when, pause=lambda _: self.fail("retry"))

                with self.assertRaisesRegex(TransportFailure, 'rate_limited'):
                    attempt(first, NOW, limited)
                first.close()
                boundary = NOW + timedelta(seconds=seconds)
                with self.assertRaisesRegex(ProviderBlocked, 'retry_after'):
                    attempt(second, boundary-timedelta(microseconds=1), lambda *a, **k: self.fail("dispatch"))
                self.assertEqual(attempt(second, boundary, lambda *a, **k: Response())['data'], {'value': 1})
                self.assertEqual(second.execute('SELECT used FROM provider_request_budget').fetchone(), (2,))
                second.close()

    def test_delayed_response_longest_hold_survives_day_change(self):
        from research.provider_control import defer_requests, reserve_request
        start = NOW + timedelta(hours=23, minutes=59)
        timing = iter([start, start + timedelta(seconds=7)])
        policy = replace(POLICY, expires_at=NOW + timedelta(days=2))

        def throttle(request, timeout):
            raise HTTPError(request.full_url, 429, 'hidden', {'Retry-After': '120'}, None)

        with self.assertRaisesRegex(TransportFailure, 'rate_limited'):
            fetch_json(self.db, policy, REVIEW, opener=throttle,
                       source_names={'Fixture'}, clock=lambda: next(timing))
        # Another in-flight response must not shorten the first hold.
        defer_requests(self.db, policy.policy_id, start + timedelta(seconds=15))

        def reserve(seconds, p=policy):
            return reserve_request(self.db, p, url=p.url, purpose=p.purpose,
                                   now=start + timedelta(seconds=seconds))

        with self.assertRaisesRegex(ProviderBlocked, 'retry_after'):
            reserve(126)
        self.assertEqual(reserve(126, replace(policy, policy_id="other"))["used"], 1)
        self.assertEqual(reserve(127)["used"], 1)

    def test_returned_429_blocks_later_calls(self):
        with self.assertRaisesRegex(TransportFailure, 'rate_limited'):
            self.fetch(lambda *a, **k: Response(status=429))
        with self.assertRaisesRegex(ProviderBlocked, 'retry_after'):
            self.fetch(lambda *a, **k: self.fail('dispatch'))
        self.assertEqual(self.used(), 1)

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
        self.assertEqual(self.used(), 1)
        with self.assertRaises(TransportFailure):
            self.fetch(fail)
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

    def test_reviewed_post_hashes_body_and_records_no_raw_identifiers(self):
        policy = EndpointPolicy('pilot-v1', 'Fixture', 'https://example.invalid/mapping',
                                'internal_research', 'review record', NOW + timedelta(days=1),
                                2, True, True, method='POST', max_page_size=10)
        review = RequestReview('pilot-v1', 'Fixture', 'review-2', max_bytes=64,
                               timeout_seconds=2, max_attempts=1,
                               body_fields=('idType', 'idValue', 'exchCode', 'micCode'),
                               body_id_types=('TICKER', 'ID_ISIN'))
        calls = []
        def open_fixture(request, timeout):
            calls.append((request.get_method(), request.data, request.headers, timeout))
            return Response()
        result = fetch_json(self.db, policy, review,
                            json_body=[{'idType': 'TICKER', 'idValue': 'ABC', 'exchCode': 'US'}],
                            method='POST', source_names={'Fixture'}, opener=open_fixture,
                            clock=lambda: NOW)
        self.assertEqual(result['data'], {'value': 1})
        self.assertEqual(calls[0][0], 'POST')
        self.assertIn('Content-type', calls[0][2])
        audit = self.db.execute(
            'SELECT method, request_hash FROM provider_request_audit').fetchone()
        self.assertEqual(audit[0], 'POST')
        self.assertEqual(len(audit[1]), 64)
        self.assertNotIn('ABC', str(audit))

    def test_post_rejects_unreviewed_body_before_reservation(self):
        policy = EndpointPolicy('pilot-v1', 'Fixture', 'https://example.invalid/mapping',
                                'internal_research', 'review record', NOW + timedelta(days=1),
                                2, True, True, method='POST', max_page_size=10)
        review = RequestReview('pilot-v1', 'Fixture', 'review-2',
                               body_fields=('idType', 'idValue'), body_id_types=('ID_ISIN',))
        with self.assertRaisesRegex(ProviderBlocked, 'body_not_reviewed'):
            fetch_json(self.db, policy, review,
                       json_body=[{'idType': 'ID_ISIN', 'idValue': 'US0000000001',
                                   'account': 'secret'}], method='POST',
                       source_names={'Fixture'}, opener=lambda *a, **k: None,
                       clock=lambda: NOW)
        self.assertEqual(self.used(), 0)

    def test_post_413_and_429_fail_without_retry(self):
        for status, reason in ((413, 'payload_too_large'), (429, 'rate_limited')):
            with self.subTest(status=status):
                policy = EndpointPolicy('pilot-v1', 'Fixture', 'https://example.invalid/mapping',
                                        'internal_research', 'review record', NOW + timedelta(days=1),
                                        2, True, True, method='POST', max_page_size=10)
                review = RequestReview('pilot-v1', 'Fixture', 'review-2', max_attempts=3,
                                       body_fields=('idType', 'idValue'),
                                       body_id_types=('ID_ISIN',))
                calls = []
                def reject(request, timeout):
                    calls.append(request.get_method())
                    raise HTTPError(request.full_url, status, 'hidden', {}, None)
                with self.assertRaisesRegex(TransportFailure, reason):
                    fetch_json(self.db, policy, review,
                               json_body=[{'idType': 'ID_ISIN', 'idValue': 'US0000000001'}],
                               method='POST', source_names={'Fixture'}, opener=reject,
                               clock=lambda: NOW)
                self.assertEqual(calls, ['POST'])


class SharedBudgetTests(unittest.TestCase):
    def setUp(self):
        from research.provider_control import SharedBudget
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = tmp.name + '/authority.sqlite'
        self.first, self.other = self.connection(), self.connection()
        self.a = SharedBudget(self.connection(self.path), 'group-a', 4)
        self.b = SharedBudget(self.connection(self.path), 'group-a', 4)
        self.clock = NOW

    def connection(self, name=':memory:'):
        db = sqlite3.connect(name)
        self.addCleanup(db.close)
        return db

    def dispatch(self, db, budget, opener, policy=POLICY):
        review = replace(REVIEW, policy_id=policy.policy_id)
        return fetch_json(db, policy, review, clock=lambda: self.clock, opener=opener,
                          shared_budget=budget, source_names={'Fixture'}, pause=lambda _: None)

    def never(self, *args, **kwargs):
        self.fail('unexpected callback')

    def ok(self, *args, **kwargs):
        return Response()

    def test_cross_store_hold_until_response_time_deadline(self):
        def throttle(request, timeout):
            self.clock += timedelta(seconds=3)
            raise HTTPError(request.full_url, 429, 'hidden', {'Retry-After': '9'}, None)
        policy = replace(POLICY, expires_at=NOW + timedelta(days=3))
        self.clock = NOW + timedelta(days=1, seconds=-2)
        with self.assertRaisesRegex(TransportFailure, 'rate_limited'):
            self.dispatch(self.first, self.a, throttle, policy)
        deadline = self.clock + timedelta(seconds=9)
        self.clock = deadline - timedelta(microseconds=1)
        for candidate in [policy, replace(policy, policy_id='another-endpoint')]:
            with self.assertRaisesRegex(ProviderBlocked, 'retry_after'):
                self.dispatch(self.other, self.b, self.never, candidate)
        self.assertFalse(self.other.in_transaction)
        self.assertFalse(self.b.connection.in_transaction)
        self.dispatch(self.other, replace(self.b, account_id='group-b'), self.ok, policy)
        self.clock = deadline
        self.dispatch(self.other, self.b, self.ok, policy)
        self.assertEqual(self.other.execute('SELECT count(*) FROM provider_request_audit').fetchone()[0], 2)

    def test_retry_charged_across_stores_and_account_limit(self):
        calls = []
        def retry_once(*args, **kwargs):
            calls.append(1)
            if len(calls) == 1:
                raise TimeoutError()
            return Response()
        self.dispatch(self.first, self.a, retry_once)
        self.assertEqual(len(calls), 2)
        with self.assertRaisesRegex(ProviderBlocked, 'daily_budget_exhausted'):
            self.dispatch(self.other, self.b, self.never)
        self.dispatch(self.other, self.b, self.ok, replace(POLICY, policy_id='two'))
        self.dispatch(self.first, self.a, self.ok, replace(POLICY, policy_id='three'))
        with self.assertRaisesRegex(ProviderBlocked, 'daily_budget_exhausted'):
            self.dispatch(self.other, self.b, self.never, replace(POLICY, policy_id='four'))
        self.assertEqual(self.other.execute('SELECT count(*) FROM provider_request_audit').fetchone()[0], 1)

    def test_autocommit_cannot_lose_reservation(self):
        if not hasattr(sqlite3.Connection, 'autocommit'):
            # Older sqlite3 uses legacy isolation even with isolation_level=None.
            self.a.connection.isolation_level = None
            self.dispatch(self.first, self.a, self.ok)
            self.assertFalse(self.a.connection.in_transaction)
            return
        for connection in (self.a.connection, self.first):
            connection.autocommit = True
            with self.assertRaisesRegex(ProviderBlocked, 'dedicated_connection_required'):
                self.dispatch(self.first, self.a, self.never)
            self.assertFalse(connection.in_transaction)
            connection.autocommit = sqlite3.LEGACY_TRANSACTION_CONTROL
        self.dispatch(self.first, self.a, self.ok)

    def test_nonpersistent_authority_disallowed(self):
        for pragma in ('journal_mode=MEMORY', 'journal_mode=OFF', 'synchronous=OFF'):
            meter = self.connection(self.path)
            meter.execute('PRAGMA ' + pragma).fetchone()
            with self.assertRaisesRegex(ProviderBlocked, 'invalid_shared_budget'):
                self.dispatch(self.first, replace(self.a, connection=meter), self.never)
            self.assertFalse(meter.in_transaction)
            meter.close()

    def test_backward_response_clock_keeps_guard(self):
        def throttle(request, timeout):
            self.clock -= timedelta(seconds=121)
            raise HTTPError(request.full_url, 429, 'hidden', {'Retry-After': '120'}, None)
        with self.assertRaisesRegex(ProviderBlocked, 'clock_regression'):
            self.dispatch(self.first, self.a, throttle)
        self.a.connection.close()
        self.clock = NOW + timedelta(seconds=119, microseconds=999999)
        with self.assertRaisesRegex(ProviderBlocked, 'request_pending'):
            self.dispatch(self.other, self.b, self.never)

    def test_interrupted_http_error_headers_are_sanitized(self):
        class Fault(dict):
            def items(self):
                raise OSError('private upstream detail')
        def fail(request, timeout):
            raise HTTPError(request.full_url, 429, 'private', Fault({'Retry-After':'20'}), None)
        with self.assertRaisesRegex(ProviderBlocked, '^response_incomplete$'):
            self.dispatch(self.first, self.a, fail)
        with self.assertRaisesRegex(ProviderBlocked, 'request_pending'):
            self.dispatch(self.other, self.b, self.never)

    def test_interrupted_response_enter_never_releases_account(self):
        class Fault(Response):
            def __enter__(self):
                raise TimeoutError()
        with self.assertRaisesRegex(ProviderBlocked, 'response_incomplete'):
            self.dispatch(self.first, self.a, lambda *a, **kw: Fault(status=429))
        with self.assertRaisesRegex(ProviderBlocked, 'request_pending'):
            self.dispatch(self.other, self.b, self.never)

    def test_failed_response_clock_cannot_trigger_retry(self):
        def throttle(request, timeout):
            return Response(status=429)
        def clock():
            if not hasattr(clock, 'started'):
                clock.started = True
                return NOW
            raise OSError('clock unavailable')
        with self.assertRaisesRegex(ProviderBlocked, 'response_clock_unavailable'):
            fetch_json(self.first, POLICY, REVIEW, clock=clock, opener=throttle,
                       shared_budget=self.a, source_names={'Fixture'}, pause=self.never)
        with self.assertRaisesRegex(ProviderBlocked, 'request_pending'):
            self.dispatch(self.other, self.b, self.never)

    def test_invalid_ledgers_do_not_fall_back(self):
        for budget in [replace(self.a, account_id=''), replace(self.a, connection=self.connection()),
                       replace(self.a, daily_requests=True), replace(self.a, daily_requests=0)]:
            with self.assertRaises(ProviderBlocked):
                self.dispatch(self.first, budget, self.never)
        self.a.connection.execute('BEGIN')
        with self.assertRaises(ProviderBlocked):
            self.dispatch(self.first, self.a, self.never)
        self.assertTrue(self.a.connection.in_transaction)
        self.a.connection.rollback()
        self.a.connection.close()
        with self.assertRaises(ProviderBlocked):
            self.dispatch(self.first, self.a, self.never)
        self.assertFalse(self.first.in_transaction)

    def test_clock_and_ceiling_changes_do_not_reset_group(self):
        self.dispatch(self.first, self.a, self.ok)
        self.clock -= timedelta(microseconds=1)
        with self.assertRaisesRegex(ProviderBlocked, 'clock_regression'):
            self.dispatch(self.other, self.b, self.never)
        self.clock = NOW
        with self.assertRaisesRegex(ProviderBlocked, 'budget_limit_changed'):
            self.dispatch(self.other, replace(self.b, daily_requests=5), self.never)
        self.dispatch(self.other, self.b, self.ok)
        with self.assertRaisesRegex(ProviderBlocked, 'daily_budget_exhausted'):
            self.dispatch(self.first, self.a, self.never)

    def test_interrupted_hold_stops_other_stores_across_midnight(self):
        def break_ledger(request, timeout):
            self.a.connection.execute('PRAGMA query_only=ON')
            raise HTTPError(request.full_url, 429, 'hidden', {'Retry-After': '120'}, None)
        policy = replace(POLICY, expires_at=NOW + timedelta(days=4))
        with self.assertRaisesRegex(ProviderBlocked, 'shared_budget_unavailable'):
            self.dispatch(self.first, self.a, break_ledger, policy)
        self.a.connection.close()
        self.clock += timedelta(days=2)
        with self.assertRaisesRegex(ProviderBlocked, 'request_pending'):
            self.dispatch(self.other, self.b, self.never, policy)
        self.dispatch(self.other, replace(self.b, account_id='group-b'), self.ok, policy)

    def test_outstanding_request_blocks_reentrant_caller_without_charging(self):
        def dispatching(*args, **kwargs):
            with self.assertRaisesRegex(ProviderBlocked, 'request_pending'):
                self.dispatch(self.other, self.b, self.never)
            return Response()
        self.dispatch(self.first, self.a, dispatching)
        self.dispatch(self.other, self.b, self.ok)
        self.assertEqual(self.other.execute('SELECT count(*) FROM provider_request_audit').fetchone()[0], 1)

    def test_reset_503_and_case_insensitive_repeated_hints(self):
        from email.message import Message
        def busy(*args, **kwargs):
            headers = Message()
            headers['Retry-After'] = '1'
            headers['retry-after'] = '50'
            headers['RateLimit-Reset'] = '100'
            raise HTTPError(POLICY.url, 503, 'hidden', headers, None)
        with self.assertRaisesRegex(TransportFailure, 'http_status'):
            self.dispatch(self.first, self.a, busy)
        self.clock += timedelta(seconds=99)
        with self.assertRaisesRegex(ProviderBlocked, 'retry_after'):
            self.dispatch(self.other, self.b, self.never)
        self.clock += timedelta(seconds=1)
        self.dispatch(self.other, self.b, self.ok)

    def test_remaining_zero_on_success_and_response_clock(self):
        def last(*args, **kwargs):
            self.clock += timedelta(seconds=6)
            response = Response()
            response.headers = {'Content-Type': 'application/json', 'ratelimit-remaining': '0',
                                'RateLimit-Reset': '15'}
            return response
        self.assertEqual(self.dispatch(self.first, self.a, last)['data'], {'value': 1})
        self.clock = NOW + timedelta(seconds=20)
        with self.assertRaisesRegex(ProviderBlocked, 'retry_after'):
            self.dispatch(self.other, self.b, self.never)
        self.clock += timedelta(seconds=1)
        self.dispatch(self.other, self.b, self.ok)

    def test_no_default_network_path_without_meter(self):
        from unittest.mock import patch
        with patch('research.provider_transport.build_opener', side_effect=self.never):
            with self.assertRaisesRegex(ProviderBlocked, 'shared_budget_required'):
                self.dispatch(self.first, None, None)


if __name__ == '__main__':
    unittest.main()
