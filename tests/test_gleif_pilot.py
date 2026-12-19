from dataclasses import replace
from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest
from urllib.parse import parse_qs, urlsplit

from research.database import connect
from research.gleif_pilot import (POLICY, build_search_url, confirm_candidate,
    fetch_candidates, import_review_ledger, normalize, persist_candidates,
    read_status, save_snapshot)
from research.provider_control import ProviderBlocked

NOW = datetime(2026, 11, 28, tzinfo=timezone.utc)
LEI = '5493001KJTIIGC8Y1R12'
PAYLOAD = {'meta': {'lastUpdate': '2026-11-27T18:00:00Z'}, 'data': [{
    'id': LEI, 'type': 'lei-records', 'attributes': {
        'entity': {'legalName': {'name': 'Example Holdings, Inc.'},
                   'jurisdiction': 'US', 'status': 'ACTIVE'},
        'registration': {'status': 'ISSUED'}}}]}


class FakeResponse:
    headers = {'Content-Type': 'application/vnd.api+json'}
    def __init__(self, body): self.body = body
    def getcode(self): return 200
    def read(self, size): return self.body[:size]
    def __enter__(self): return self
    def __exit__(self, *args): pass


class GleifPilotTests(unittest.TestCase):
    def test_policy_uses_reviewed_bounded_live_schema_gate(self):
        self.assertEqual(POLICY.source, 'GLEIF')
        self.assertEqual(POLICY.allowed_query_parameters,
                         ('filter[entity.legalName]', 'page[number]', 'page[size]'))
        self.assertTrue(POLICY.enabled)
        db = sqlite3.connect(':memory:')
        with self.assertRaisesRegex(ProviderBlocked, 'disabled'):
            fetch_candidates(db, 'Example Holdings', policy=replace(POLICY, enabled=False))
        db.close()

    def test_query_url_uses_only_allowlisted_filters_and_bounded_page(self):
        url = build_search_url('  Example   Holdings ', page_size=5)
        parsed = urlsplit(url)
        self.assertEqual(parsed.scheme, 'https')
        self.assertEqual(parsed.netloc, 'api.gleif.org')
        self.assertEqual(parse_qs(parsed.query), {
            'filter[entity.legalName]': ['Example Holdings'], 'page[number]': ['1'], 'page[size]': ['5']})
        with self.assertRaisesRegex(ProviderBlocked, 'invalid_page_size'):
            build_search_url('Example', page_size=11)
        with self.assertRaisesRegex(ProviderBlocked, 'invalid_query'):
            build_search_url(' ')

    def test_normalization_creates_candidates_without_issuer_link(self):
        result = normalize(PAYLOAD, query='Example Holdings', retrieved_at=NOW.isoformat(), page_size=10)
        candidate = result['candidates'][0]
        self.assertEqual(candidate['lei'], LEI)
        self.assertEqual(candidate['legal_name'], 'Example Holdings, Inc.')
        self.assertEqual(candidate['registration_status'], 'ISSUED')
        self.assertRegex(candidate['candidate_id'], r'^[a-f0-9]{64}$')
        self.assertNotIn('cik', candidate)
        with self.assertRaisesRegex(ValueError, 'duplicate_lei'):
            normalize({'data': PAYLOAD['data'] * 2}, query='Example', retrieved_at=NOW.isoformat())

    def test_bounded_fetch_reserves_before_one_successful_request(self):
        calls = []
        db = sqlite3.connect(':memory:')
        def opener(request, timeout):
            calls.append((request.full_url, timeout))
            return FakeResponse(json.dumps(PAYLOAD).encode())
        policy = replace(POLICY, enabled=True)
        result = fetch_candidates(db, 'Example Holdings', policy=policy, opener=opener,
                                  clock=lambda: NOW, page_size=1)
        self.assertEqual(len(result['candidates']), 1)
        self.assertEqual(calls[0][1], policy.timeout_seconds)
        self.assertEqual(db.execute('SELECT used FROM provider_request_budget').fetchone()[0], 1)
        db.close()

    def test_candidates_are_cached_separately_and_require_review_to_link(self):
        result = normalize(PAYLOAD, query='Example Holdings', retrieved_at=NOW.isoformat())
        with tempfile.TemporaryDirectory() as directory:
            db = connect(Path(directory) / 'research.sqlite3')
            db.execute("INSERT INTO issuers VALUES (?,?,?,?,?)",
                       ('0000000001', 'Example Holdings, Inc.', None, None, NOW.isoformat()))
            persist_candidates(db, result)
            candidate = db.execute('SELECT candidate_id FROM gleif_entity_candidates').fetchone()
            from research.entities import migrate as migrate_entities
            migrate_entities(db)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM entity_identifiers WHERE scheme="LEI"').fetchone()[0], 0)
            with self.assertRaisesRegex(ValueError, 'review_metadata_required'):
                confirm_candidate(db, candidate_id=candidate['candidate_id'], cik='0000000001',
                                  reviewer='Analyst', note=' ')
            linked = confirm_candidate(db, candidate_id=candidate['candidate_id'], cik='0000000001',
                                       reviewer='Analyst', note='Legal name and jurisdiction match checked')
            self.assertEqual(linked['status'], 'human_confirmed')
            self.assertEqual(db.execute('SELECT value FROM entity_identifiers WHERE scheme="LEI"').fetchone()[0], LEI)
            self.assertEqual(db.execute('SELECT note FROM entity_identifier_reviews').fetchone()[0],
                             'Legal name and jurisdiction match checked')
            self.assertEqual(confirm_candidate(db, candidate_id=candidate['candidate_id'], cik='0000000001',
                reviewer='Analyst', note='Already reviewed')['status'], 'already_confirmed')
            db.close()

    def test_review_ledger_import_applies_only_audited_confirmations(self):
        with tempfile.TemporaryDirectory() as directory:
            db = connect(Path(directory) / 'research.sqlite3')
            db.execute("INSERT INTO issuers VALUES (?,?,?,?,?)",
                       ('0000000001', 'Example Holdings, Inc.', None, None, NOW.isoformat()))
            candidate = normalize(PAYLOAD, query='Example Holdings', retrieved_at=NOW.isoformat())['candidates'][0]
            persist_candidates(db, {'candidates':[candidate]})
            ledger = {'format':'yelsky-gleif-review-v1','decisions':[{
                'candidate_id':candidate['candidate_id'],'cik':'0000000001',
                'reviewer':'Analyst','note':'Compared the issuer filing and official legal registration record.',
                'reviewed_at':NOW.isoformat(),'decision':'confirmed'}]}
            self.assertEqual(import_review_ledger(db, ledger)['confirmed'], 1)
            self.assertEqual(db.execute('SELECT value FROM entity_identifiers WHERE scheme="LEI"').fetchone()[0], LEI)
            self.assertEqual(import_review_ledger(db, ledger)['results'][0]['status'], 'already_confirmed')
            ledger['decisions'][0]['decision'] = 'rejected'
            with self.assertRaisesRegex(ValueError, 'only_confirmations'):
                import_review_ledger(db, ledger)
            db.close()

    def test_enabled_status_is_explicit_and_cache_is_private(self):
        result = normalize(PAYLOAD, query='Private test query', retrieved_at=NOW.isoformat())
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'gleif.json'
            save_snapshot(result, path)
            status = read_status(path, now=NOW)
            self.assertEqual(status['status'], 'available')
            self.assertNotIn('query', status)


if __name__ == '__main__':
    unittest.main()
