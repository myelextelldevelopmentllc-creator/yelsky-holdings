"""Historical replay of the two internal pilots. No live requests."""
from dataclasses import replace
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from research import gleif_pilot as lei, gscpi_pilot as fed
from research.provider_control import ProviderBlocked


CSV = b'Date,01-Nov-2026\n01-Jan-2026,1.0\n01-Feb-2026,1.2\n'


class ReviewClockTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.files = {p: Path(tmp.name) / p.POLICY_ID for p in (lei, fed)}
        self.at = datetime(2026, 12, 27, 12, tzinfo=timezone.utc)
        self.legal = lei.normalize({'data': [{'id': 'A' * 20, 'attributes': {
            'entity': {'legalName': 'Private test result'}}}]},
            query='Private query', retrieved_at=self.at.isoformat())
        lei.save_snapshot(self.legal, self.files[lei])
        self.save(CSV, self.at)

    def save(self, raw, instant):
        fed.store_snapshot(self.db, fed.parse_csv(raw, retrieved_at=instant.isoformat()),
                           self.files[fed])

    def status(self, p, now):
        if p is lei:
            return lei.read_status(self.files[p], now=now)
        return fed.status(self.db, self.files[p], now=now)

    def test_exact_utc_expiry_blocks_before_cache_or_request(self):
        for p in self.files:
            edge = p.POLICY.expires_at.astimezone(timezone(timedelta(hours=-7)))
            with self.subTest(policy=p.POLICY_ID):
                self.assertEqual(self.status(p, edge - timedelta(microseconds=1))['status'], 'available')
                for now in (edge, edge + timedelta(days=1)):
                    with patch.object(Path, 'open', side_effect=AssertionError('read expired cache')):
                        status = self.status(p, now)
                    self.assertEqual(status['status'], 'blocked')
                    self.assertEqual(status['reason'], 'review_expired')
                    with self.assertRaisesRegex(ProviderBlocked, 'review_expired'):
                        if p is lei:
                            lei.fetch_candidates(self.db, 'query', clock=lambda: now, opener=self.fail)
                        else:
                            fed.fetch_pilot(self.db, clock=lambda: now, opener=self.fail)

    def test_revoke_free_evidence_even_with_fresh_cache(self):
        for p in self.files:
            with self.subTest(policy=p.POLICY_ID), patch.object(
                    p, 'POLICY', replace(p.POLICY, free_access_verified=False)):
                self.assertEqual(self.status(p, self.at)['status'], 'blocked')

    def test_no_future_or_ambiguous_observations(self):
        for p in self.files:
            for now in (self.at - timedelta(seconds=1), self.at.replace(tzinfo=None)):
                with self.subTest(policy=p.POLICY_ID, now=now):
                    result = self.status(p, now)
                    self.assertEqual(result['status'], 'unconfigured')
                    self.assertNotIn('latest_value', result)
                    self.assertNotIn('Private', str(result))

    def test_bounded_read_and_consistent_cache(self):
        for p, path in self.files.items():
            data = json.loads(path.read_bytes())
            for key, value in [('attribution', 'Private'), ('source_url', 'Private'),
                               ('terms_url', 'Private'), ('retrieved_at', '2026-12-27')]:
                with self.subTest(policy=p.POLICY_ID, field=key):
                    path.write_text(json.dumps({**data, key: value}))
                    self.assertEqual(self.status(p, self.at)['status'], 'unconfigured')
            path.write_bytes(b'X' * (p.POLICY.max_bytes + 1))
            self.assertEqual(self.status(p, self.at)['reason'], 'cache_size_limit')

    def test_no_private_candidate_or_cache_content_in_status(self):
        path = self.files[lei]
        self.assertNotIn('Private', str(self.status(lei, self.at)))
        for field, value in [('source_updated', 'Private'), ('candidates', 'Private'),
                             ('candidates', self.legal['candidates'] * 2), ('candidates', [{}])]:
            with self.subTest(field=field):
                path.write_text(json.dumps({**self.legal, field: value}))
                self.assertEqual(self.status(lei, self.at)['status'], 'unconfigured')

    def test_last_observation_not_last_csv_line(self):
        header, first, second = CSV.splitlines(keepends=True)
        self.save(header + second + first, self.at)
        self.assertEqual(self.status(fed, self.at)['latest_observation'], '2026-02-01')

    def test_cache_must_reconcile_to_full_latest_release(self):
        path = self.files[fed]
        data = json.loads(path.read_bytes())
        rows = data['latest_rows']
        for bad in [[], rows[1:], rows * 2, [rows[0], {**rows[1], 'value': False}],
                    [rows[0], {**rows[1], 'value': 99}], [rows[0], {**rows[1], 'series': 'Other'}]]:
            with self.subTest(rows=len(bad)):
                path.write_text(json.dumps({**data, 'latest_rows': bad}))
                self.assertEqual(self.status(fed, self.at)['status'], 'unconfigured')

    def test_replay_preserves_first_receipt_and_conflicts_rollback(self):
        later = self.at + timedelta(hours=1)
        self.save(CSV, later)
        prior = self.files[fed].read_bytes()
        conflict = CSV.replace(b'01-Jan', b'01-Mar').replace(b',1.2', b',99')
        with self.assertRaisesRegex(ValueError, 'vintage_conflict'):
            self.save(conflict, later)
        self.assertEqual(prior, self.files[fed].read_bytes())
        self.assertEqual(self.db.execute('SELECT retrieved_at FROM gscpi_observations').fetchall(),
                         [(self.at.isoformat(),)] * 2)
        self.save(CSV.replace(b'Nov', b'Dec').replace(b',1.2', b',1.3'), later)
        self.assertEqual(self.status(fed, later)['latest_value'], 1.3)
        self.assertEqual(self.status(fed, later)['vintage_observations'], 4)

    def test_age_limits_are_inclusive_even_with_a_non_utc_clock(self):
        for p in self.files:
            with self.subTest(policy=p.POLICY_ID):
                age = timedelta(hours=p.POLICY.max_cache_age_hours)
                start = self.at - age
                if p is lei:
                    lei.save_snapshot(lei.normalize({'data': []}, query='Empty',
                                                    retrieved_at=start.isoformat()), self.files[p])
                else:
                    self.db.execute('DELETE FROM gscpi_observations')
                    self.db.commit()
                    self.save(CSV, start)
                local = self.at.astimezone(timezone(timedelta(hours=9)))
                self.assertEqual(self.status(p, local)['status'], 'available')
                self.assertEqual(self.status(p, local + timedelta(microseconds=1))['status'], 'stale')

    def test_no_old_release_or_truncated_replay_can_replace_newer_cache(self):
        self.save(CSV.replace(b'Nov', b'Dec'), self.at)
        for old in (CSV, CSV.replace(b'Nov', b'Dec').splitlines(keepends=True)[0] + CSV.splitlines()[1]):
            with self.assertRaisesRegex(ValueError, 'incomplete_or_old_vintage'):
                self.save(old, self.at)
            self.assertEqual(self.status(fed, self.at)['latest_vintage'], '2026-12-01')

    def test_conflict_does_not_leave_partial_batch_in_autocommit_database(self):
        self.db.isolation_level = None
        conflict = CSV.replace(b'01-Jan', b'01-Mar').replace(b',1.2', b',99')
        with self.assertRaisesRegex(ValueError, 'vintage_conflict'):
            self.save(conflict, self.at)
        self.assertEqual(self.status(fed, self.at)['vintage_observations'], 2)

    def test_no_observation_after_release_or_release_after_receipt(self):
        for payload in (CSV.replace(b'Feb', b'Dec'), CSV.replace(b'01-Nov', b'31-Dec')):
            with self.subTest(payload=payload), self.assertRaises(ValueError):
                fed.parse_csv(payload, retrieved_at=self.at.isoformat())

    def test_current_policy_wins_over_enabled_defaults_on_requests_and_cache(self):
        for p in self.files:
            original = p.POLICY
            for change in (dict(enabled=False), dict(free_access_verified=False),
                           dict(purpose='public'), dict(rights_evidence=' ')):
                with self.subTest(policy=original.policy_id, change=change), patch.object(
                        p, 'POLICY', replace(original, **change)):
                    self.assertIn(self.status(p, self.at)['status'], ('disabled', 'blocked'))
                    with self.assertRaises(ProviderBlocked):
                        if p is lei:
                            lei.fetch_candidates(self.db, 'Private', clock=lambda: self.at, opener=self.fail)
                        else:
                            fed.fetch_pilot(self.db, clock=lambda: self.at, opener=self.fail)
                    if p is lei:
                        with self.assertRaises(ProviderBlocked):
                            lei.fetch_candidates(self.db, 'Private', clock=lambda: self.at,
                                                 policy=original, opener=self.fail)

    def test_cache_cannot_predate_an_observations_first_receipt(self):
        path = self.files[fed]
        early = self.at - timedelta(seconds=1)
        previous = path.read_bytes()
        with self.assertRaisesRegex(ValueError, 'incomplete_or_old_vintage'):
            self.save(CSV, early)
        self.assertEqual(path.read_bytes(), previous)
        data = json.loads(previous)
        data['retrieved_at'] = early.isoformat()
        path.write_text(json.dumps(data))
        self.assertEqual(self.status(fed, early)['status'], 'unconfigured')
