"""Bounded GLEIF legal-entity search candidates; linking always requires review."""
import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from research.provider_control import ProviderBlocked, load_endpoint_policy, reserve_request

POLICY_ID = 'gleif-lei-name-search-v1'
POLICY = load_endpoint_policy(POLICY_ID)
SOURCE_PAGE = 'https://www.gleif.org/en/lei-data/gleif-api/'
TERMS_URL = 'https://www.gleif.org/en/meta/lei-data-terms-of-use'
MAX_QUERY_LENGTH = 100


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def build_search_url(query, *, policy=None, page_size=10):
    """Build only the exact reviewed name filter and page parameters."""
    if policy is None:
        policy = POLICY
    if not isinstance(query, str):
        raise ProviderBlocked('invalid_query')
    query = ' '.join(query.split())
    if not 1 <= len(query) <= MAX_QUERY_LENGTH or any(ord(c) < 32 for c in query):
        raise ProviderBlocked('invalid_query')
    if type(page_size) is not int or not 1 <= page_size <= policy.max_page_size:
        raise ProviderBlocked('invalid_page_size')
    params = [('filter[entity.legalName]', query),
              ('page[number]', '1'), ('page[size]', str(page_size))]
    if {name for name, _ in params} - set(policy.allowed_query_parameters):
        raise ProviderBlocked('query_parameter_not_allowed')
    return policy.url + '?' + urlencode(params)


def normalize(payload, *, query, retrieved_at, page_size=10):
    """Keep only identity fields needed for a reviewable candidate, never auto-link."""
    if not isinstance(payload, dict) or not isinstance(payload.get('data'), list):
        raise ValueError('schema_mismatch')
    data = payload['data']
    if len(data) > page_size:
        raise ValueError('page_size_exceeded')
    candidates = []
    seen = set()
    for record in data:
        if not isinstance(record, dict) or not isinstance(record.get('attributes'), dict):
            raise ValueError('schema_mismatch')
        attrs = record['attributes']
        entity = attrs.get('entity')
        if not isinstance(entity, dict):
            raise ValueError('schema_mismatch')
        legal_name = entity.get('legalName')
        if isinstance(legal_name, dict):
            legal_name = legal_name.get('name')
        lei = attrs.get('lei') or record.get('id')
        if (not isinstance(lei, str) or not re.fullmatch(r'[A-Z0-9]{20}', lei)
                or not isinstance(legal_name, str) or not legal_name.strip()):
            raise ValueError('schema_mismatch')
        if lei in seen:
            raise ValueError('duplicate_lei')
        seen.add(lei)
        candidate_id = hashlib.sha256('\0'.join((query, lei, retrieved_at)).encode()).hexdigest()
        registration = attrs.get('registration') or {}
        candidates.append({
            'candidate_id': candidate_id, 'lei': lei, 'legal_name': legal_name.strip(),
            'jurisdiction': entity.get('jurisdiction'),
            'entity_status': entity.get('status'),
            'registration_status': registration.get('status'),
            'query': query, 'retrieved_at': retrieved_at,
            'source_url': SOURCE_PAGE,
        })
    meta = payload.get('meta') or {}
    return {'query': query, 'retrieved_at': retrieved_at,
            'source_updated': meta.get('lastUpdate') or meta.get('lastUpdated'),
            'candidates': candidates, 'source': 'GLEIF',
            'attribution': 'Global Legal Entity Identifier Foundation (GLEIF), Global LEI Index; CC0 1.0.',
            'terms_url': TERMS_URL, 'source_url': SOURCE_PAGE,
            'linking_policy': 'Search results are candidates only; human confirmation is required before an LEI is linked to a YELSKY issuer.'}


def fetch_candidates(db, query, *, policy=None, opener=None, clock=None,
                     page_size=10):
    """One rights-gated, quota-reserved GET. No retries, redirects, or auto-linking."""
    now = clock() if clock else datetime.now(timezone.utc)
    if policy is None:
        policy = POLICY
    if policy.enabled is not True:
        raise ProviderBlocked('disabled')
    if policy != POLICY:
        raise ProviderBlocked('policy_mismatch')
    url = build_search_url(query, policy=policy, page_size=page_size)
    reserve_request(db, policy, url=policy.url, purpose='internal_research', now=now)
    opener = opener or build_opener(_NoRedirect()).open
    try:
        request = Request(url, headers={'Accept': 'application/vnd.api+json',
                                       'User-Agent': 'YELSKY HOLDINGS research application'})
        with opener(request, timeout=policy.timeout_seconds) as response:
            if response.getcode() != 200:
                raise ProviderBlocked('http_status')
            content_type = response.headers.get('Content-Type', '').split(';')[0].lower()
            if content_type != 'application/vnd.api+json':
                raise ProviderBlocked('content_type')
            raw = response.read(policy.max_bytes + 1)
        if len(raw) > policy.max_bytes:
            raise ProviderBlocked('response_too_large')
        payload = json.loads(raw.decode('utf-8'))
        return normalize(payload, query=' '.join(query.split()),
                         retrieved_at=now.astimezone(timezone.utc).isoformat(),
                         page_size=page_size)
    except ProviderBlocked:
        raise
    except (HTTPError, URLError, TimeoutError, OSError, UnicodeError,
            ValueError, TypeError):
        raise ProviderBlocked('provider_or_schema_failure') from None


def persist_candidates(db, result):
    """Persist source candidates separately from confirmed YELSKY identifiers."""
    db.execute('CREATE TABLE IF NOT EXISTS gleif_entity_candidates ('
        'candidate_id TEXT PRIMARY KEY,query TEXT NOT NULL,lei TEXT NOT NULL,legal_name TEXT NOT NULL,'
        'jurisdiction TEXT,entity_status TEXT,registration_status TEXT,retrieved_at TEXT NOT NULL,'
        'source_url TEXT NOT NULL,UNIQUE(query,lei,retrieved_at))')
    with db:
        for row in result['candidates']:
            candidate_id = row.get('candidate_id') or hashlib.sha256('\0'.join((row['query'], row['lei'], row['retrieved_at'])).encode()).hexdigest()
            db.execute('INSERT OR IGNORE INTO gleif_entity_candidates VALUES (?,?,?,?,?,?,?,?,?)',
                       (candidate_id, row['query'], row['lei'], row['legal_name'],
                        row['jurisdiction'], row['entity_status'], row['registration_status'],
                        row['retrieved_at'], row['source_url']))
    return len(result['candidates'])


def save_snapshot(result, cache_path):
    target = Path(cache_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(target.suffix + '.tmp')
    temporary.write_text(json.dumps(result, ensure_ascii=True, separators=(',', ':')),
                         encoding='utf-8')
    temporary.replace(target)


def read_status(cache_path, *, now=None):
    """Return safe status only; cached entity candidates remain private."""
    if POLICY.enabled is not True:
        return {'status': 'disabled', 'source': 'GLEIF',
                'reason': 'endpoint schema verification pending', 'candidate_count': 0}
    if (POLICY.purpose != 'internal_research' or not isinstance(POLICY.rights_evidence, str)
            or not POLICY.rights_evidence.strip()):
        return {'status': 'blocked', 'source': 'GLEIF',
                'reason': 'incomplete_policy', 'candidate_count': 0}
    if POLICY.free_access_verified is not True:
        return {'status': 'blocked', 'source': 'GLEIF',
                'reason': 'free_access_unverified', 'candidate_count': 0}
    try:
        current = datetime.now(timezone.utc) if now is None else now
        if not isinstance(current, datetime) or current.utcoffset() is None:
            raise ValueError('timezone_required')
        current = current.astimezone(timezone.utc)
        if current >= POLICY.expires_at:
            return {'status': 'blocked', 'source': 'GLEIF',
                    'reason': 'review_expired', 'candidate_count': 0}
        with Path(cache_path).open('rb') as stream:
            raw = stream.read(POLICY.max_bytes + 1)
        if len(raw) > POLICY.max_bytes:
            return {'status': 'unavailable', 'source': 'GLEIF', 'reason': 'cache_size_limit'}
        data = json.loads(raw.decode('utf-8'))
        retrieved = datetime.fromisoformat(data['retrieved_at'])
        if retrieved.utcoffset() is None or retrieved > current:
            raise ValueError('invalid_receipt')
        updated = data.get('source_updated')
        if updated is not None:
            if not isinstance(updated, str):
                raise ValueError('invalid_update')
            stamp = datetime.fromisoformat(updated.replace('Z', '+00:00'))
            if (stamp.utcoffset() is None or stamp > retrieved
                    or not re.fullmatch(r'[0-9T:.+Z -]{19,35}', updated)):
                raise ValueError('invalid_update')
        # Public health must never echo unverified cache text or the query.
        expected = normalize({'data': []}, query='', retrieved_at=data['retrieved_at'])
        for field in ('attribution', 'source', 'source_url', 'terms_url'):
            if data[field] != expected[field]:
                raise ValueError('unexpected_source')
        candidates = data['candidates']
        if not isinstance(candidates, list) or len(candidates) > POLICY.max_page_size:
            raise ValueError('invalid_candidates')
        seen = set()
        for row in candidates:
            if (not re.fullmatch(r'[A-Z0-9]{20}', row['lei']) or row['lei'] in seen
                    or row['retrieved_at'] != data['retrieved_at'] or row['query'] != data['query']
                    or row['source_url'] != SOURCE_PAGE
                    or not isinstance(row['legal_name'], str) or not row['legal_name'].strip()):
                raise ValueError('invalid_candidate')
            seen.add(row['lei'])
        age = current - retrieved.astimezone(timezone.utc)
        return {'status': 'available' if age.total_seconds() <= POLICY.max_cache_age_hours * 3600 else 'stale',
                'source': 'GLEIF', 'candidate_count': len(candidates),
                'retrieved_at': retrieved.isoformat(), 'source_updated': updated,
                'attribution': expected['attribution'], 'terms_url': TERMS_URL}
    except (OSError, KeyError, TypeError, ValueError, OverflowError, RecursionError):
        return {'status': 'unconfigured', 'source': 'GLEIF', 'candidate_count': 0}


def confirm_candidate(db, *, candidate_id, cik, reviewer, note, observed_at=None):
    """Add an LEI to YELSKY only after an explicit human decision and audit note."""
    if not all(isinstance(value, str) and value.strip() for value in (candidate_id, cik, reviewer, note)):
        raise ValueError('review_metadata_required')
    from .entities import migrate as migrate_entities
    migrate_entities(db)
    candidate = db.execute('SELECT lei FROM gleif_entity_candidates WHERE candidate_id=?',
                           (candidate_id,)).fetchone()
    issuer = db.execute('SELECT entity_id FROM entity_issuer_links WHERE cik=?', (cik,)).fetchone()
    if not candidate or not issuer:
        raise ValueError('candidate_or_issuer_missing')
    db.execute('CREATE TABLE IF NOT EXISTS entity_identifier_reviews ('
        'candidate_id TEXT PRIMARY KEY,entity_id TEXT NOT NULL,cik TEXT NOT NULL,lei TEXT NOT NULL,'
        'reviewed_at TEXT NOT NULL,reviewer TEXT NOT NULL,note TEXT NOT NULL)')
    db.execute('CREATE UNIQUE INDEX IF NOT EXISTS idx_entity_identifier_reviews_lei '
               'ON entity_identifier_reviews(lei)')
    linked = db.execute('SELECT cik FROM entity_identifier_reviews WHERE lei=?',
                        (candidate['lei'],)).fetchone()
    if linked:
        if linked['cik'] != cik:
            raise ValueError('lei_already_linked_to_another_issuer')
        return {'entity_id': issuer['entity_id'], 'cik': cik, 'lei': candidate['lei'],
                'status': 'already_confirmed'}
    instant = observed_at or datetime.now(timezone.utc).isoformat()
    if datetime.fromisoformat(instant.replace('Z', '+00:00')).tzinfo is None:
        raise ValueError('timezone_required')
    db.execute('SAVEPOINT gleif_identity_review')
    try:
        db.execute('INSERT INTO entity_identifier_reviews VALUES (?,?,?,?,?,?,?)',
                   (candidate_id, issuer['entity_id'], cik, candidate['lei'], instant, reviewer.strip(), note.strip()))
        db.execute('INSERT OR IGNORE INTO entity_identifiers VALUES (?,?,?,?,?,?)',
                   (issuer['entity_id'], 'LEI', candidate['lei'], 'GLEIF', instant,
                    'GLEIF API candidate; human-confirmed review ' + candidate_id))
        db.execute('RELEASE gleif_identity_review')
    except BaseException:
        db.execute('ROLLBACK TO gleif_identity_review')
        db.execute('RELEASE gleif_identity_review')
        raise
    return {'entity_id': issuer['entity_id'], 'cik': cik, 'lei': candidate['lei'],
            'status': 'human_confirmed'}


def import_review_ledger(db, ledger):
    """Apply only explicitly confirmed, audited links exported from the review UI."""
    if not isinstance(ledger, dict) or ledger.get('format') != 'yelsky-gleif-review-v1':
        raise ValueError('invalid_review_ledger')
    decisions = ledger.get('decisions')
    if not isinstance(decisions, list) or not decisions or len(decisions) > 1000:
        raise ValueError('invalid_review_decisions')
    confirmed = [item for item in decisions if isinstance(item, dict) and item.get('decision') == 'confirmed']
    if len(confirmed) != len(decisions):
        raise ValueError('ledger_must_contain_only_confirmations')
    ids = [item.get('candidate_id') for item in confirmed]
    if any(not isinstance(value, str) for value in ids) or len(set(ids)) != len(ids):
        raise ValueError('invalid_or_duplicate_candidate_id')
    results = []
    for item in confirmed:
        results.append(confirm_candidate(db, candidate_id=item.get('candidate_id'),
            cik=item.get('cik'), reviewer=item.get('reviewer'), note=item.get('note'),
            observed_at=item.get('reviewed_at')))
    return {'confirmed': len(results), 'results': results}
