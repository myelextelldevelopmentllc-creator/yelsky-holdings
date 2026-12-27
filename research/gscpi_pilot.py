"""Vintage-preserving New York Fed Global Supply Chain Pressure Index pilot."""
import csv
from datetime import date, datetime, timedelta, timezone
import io
from pathlib import Path
import json
import sqlite3
import math
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from research.provider_control import ProviderBlocked, load_endpoint_policy, reserve_request

POLICY_ID = 'nyfed-gscpi-v1'
POLICY = load_endpoint_policy(POLICY_ID)
URL = POLICY.url
TERMS = 'https://www.newyorkfed.org/privacy/termsofuse'
SOURCE_PAGE = 'https://www.newyorkfed.org/research/policy/gscpi'


ATTRIBUTION = 'Federal Reserve Bank of New York, Global Supply Chain Pressure Index, https://www.newyorkfed.org/research/policy/gscpi. Normalized from the vintage matrix; historical revisions retained.'


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def _release_date(header):
    try:
        serial = int(header)
        # Excel 1900 date system, including its historical leap-year convention.
        return (date(1899, 12, 30) + timedelta(days=serial)).isoformat()
    except (ValueError, OverflowError):
        return datetime.strptime(header.strip(), '%d-%b-%Y').date().isoformat()


def parse_csv(raw, *, retrieved_at):
    """Parse full release-vintage matrix; never overwrite old values with latest."""
    text = raw.decode('utf-8-sig')
    reader = csv.reader(io.StringIO(text))
    header = next(reader, None)
    if not header or header[0].strip().lower() != 'date' or len(header) < 2:
        raise ValueError('schema_mismatch')
    vintages = [_release_date(x) for x in header[1:]]
    if len(set(vintages)) != len(vintages):
        raise ValueError('duplicate_vintage')
    receipt = datetime.fromisoformat(retrieved_at)
    if receipt.utcoffset() is None or max(vintages) > receipt.astimezone(timezone.utc).date().isoformat():
        raise ValueError('invalid_release_date')
    rows = []
    seen = set()
    for record in reader:
        if not record or not any(x.strip() for x in record):
            continue
        if len(record) != len(header):
            raise ValueError('row_width')
        observation = datetime.strptime(record[0].strip(), '%d-%b-%Y').date().isoformat()
        if observation in seen:
            raise ValueError('duplicate_observation')
        seen.add(observation)
        for vintage, raw_value in zip(vintages, record[1:]):
            raw_value = raw_value.strip()
            if not raw_value:
                continue
            if raw_value.upper() in ('#N/A', 'N/A'):
                continue
            if observation > vintage:
                raise ValueError('observation_after_vintage')
            value = float(raw_value)
            if not math.isfinite(value):
                raise ValueError('invalid_value')
            rows.append({'observation_date': observation, 'vintage_date': vintage,
                         'value': value, 'series': 'GSCPI'})
    if not rows:
        raise ValueError('empty_series')
    latest_vintage = max(vintages)
    latest = [r for r in rows if r['vintage_date'] == latest_vintage]
    latest.sort(key=lambda row: row['observation_date'])
    if not latest:
        raise ValueError('empty_latest_vintage')
    return {'rows': rows, 'latest_rows': latest, 'latest_vintage': latest_vintage,
            'retrieved_at': retrieved_at, 'source_updated': latest_vintage,
            'source': 'Federal Reserve Bank of New York',
            'attribution': ATTRIBUTION,
            'terms_url': TERMS, 'source_url': SOURCE_PAGE}


def fetch_pilot(db, *, opener=None, clock=None):
    """One bounded request. No retries; daily reservation is charged on failure."""
    now = clock() if clock else datetime.now(timezone.utc)
    reserve_request(db, POLICY, url=URL, purpose='internal_research', now=now)
    opener = opener or build_opener(_NoRedirect()).open
    try:
        request = Request(URL, headers={'Accept':'text/csv', 'User-Agent':'Yelsky research contact data@yelskyholdings.org'})
        with opener(request, timeout=POLICY.timeout_seconds) as response:
            if response.getcode() != 200:
                raise ProviderBlocked('http_status')
            if response.headers.get('Content-Type','').split(';')[0].lower() != 'text/csv':
                raise ProviderBlocked('content_type')
            raw=response.read(POLICY.max_bytes + 1)
        if len(raw)>POLICY.max_bytes:
            raise ProviderBlocked('response_too_large')
        return parse_csv(raw, retrieved_at=now.astimezone(timezone.utc).isoformat())
    except ProviderBlocked:
        raise
    except (HTTPError, URLError, TimeoutError, OSError, UnicodeError, ValueError):
        raise ProviderBlocked('provider_or_schema_failure') from None


def store_snapshot(db, snapshot, cache_path):
    db.execute('CREATE TABLE IF NOT EXISTS gscpi_observations ('
               'observation_date TEXT NOT NULL,vintage_date TEXT NOT NULL,value REAL NOT NULL,'
               'retrieved_at TEXT NOT NULL,PRIMARY KEY(observation_date,vintage_date))')
    # Same release and amount is an idempotent replay. A new release gets
    # a new row. A changed amount under an existing key invalidates the batch.
    db.execute('SAVEPOINT gscpi_import')
    try:
        db.executemany('INSERT INTO gscpi_observations VALUES (?,?,?,?) '
                       'ON CONFLICT(observation_date,vintage_date) DO NOTHING',
                       [(r['observation_date'], r['vintage_date'], r['value'], snapshot['retrieved_at'])
                        for r in snapshot['rows']])
        for row in snapshot['rows']:
            stored = db.execute('SELECT value FROM gscpi_observations '
                                'WHERE observation_date=? AND vintage_date=?',
                                (row['observation_date'], row['vintage_date'])).fetchone()
            if stored[0] != row['value']:
                raise ValueError('vintage_conflict')
        if not _matches_latest(db, snapshot):
            raise ValueError('incomplete_or_old_vintage')
    except Exception:
        db.execute('ROLLBACK TO gscpi_import')
        raise
    finally:
        db.execute('RELEASE gscpi_import')
    target=Path(cache_path);target.parent.mkdir(parents=True,exist_ok=True)
    temp=target.with_suffix(target.suffix+'.tmp')
    temp.write_text(json.dumps({'latest_rows':snapshot['latest_rows'],'latest_vintage':snapshot['latest_vintage'],
        'retrieved_at':snapshot['retrieved_at'],'attribution':snapshot['attribution'],
        'terms_url':snapshot['terms_url'],'source_url':snapshot['source_url']},separators=(',',':')),encoding='utf-8')
    temp.replace(target)


def _matches_latest(db, cached):
    """Reconcile all latest observations, including dates and ordering."""
    vintage = db.execute('SELECT MAX(vintage_date) FROM gscpi_observations').fetchone()[0]
    rows = cached['latest_rows']
    if not vintage or vintage != cached['latest_vintage'] or not isinstance(rows, list) or not rows:
        return False
    receipt = datetime.fromisoformat(cached['retrieved_at'])
    expected = db.execute('SELECT observation_date, value, retrieved_at FROM gscpi_observations '
                          'WHERE vintage_date=? ORDER BY observation_date', (vintage,))
    for row in rows:
        stored = expected.fetchone()
        if (not stored or row['series'] != 'GSCPI' or row['vintage_date'] != vintage
                or type(row['value']) not in (int, float) or not math.isfinite(row['value'])
                or (row['observation_date'], row['value']) != tuple(stored[:2])
                or datetime.fromisoformat(stored[2]) > receipt
                or date.fromisoformat(row['observation_date']) > date.fromisoformat(vintage)):
            return False
    return expected.fetchone() is None


def status(db, cache_path, *, now=None):
    source = 'New York Fed GSCPI'
    try:
        if (POLICY.purpose != 'internal_research' or not isinstance(POLICY.rights_evidence, str)
                or not POLICY.rights_evidence.strip()):
            return {'status': 'blocked', 'source': source, 'reason': 'incomplete_policy'}
        if POLICY.enabled is not True or POLICY.free_access_verified is not True:
            return {'status': 'blocked', 'source': source, 'reason': 'policy_disabled'}
        current = datetime.now(timezone.utc) if now is None else now
        if not isinstance(current, datetime) or current.utcoffset() is None:
            raise ValueError('timezone_required')
        current = current.astimezone(timezone.utc)
        if current >= POLICY.expires_at:
            return {'status': 'blocked', 'source': source, 'reason': 'review_expired'}
        with Path(cache_path).open('rb') as stream:
            raw = stream.read(POLICY.max_bytes + 1)
        if len(raw) > POLICY.max_bytes:
            return {'status': 'unavailable', 'source': source, 'reason': 'cache_size_limit'}
        cached = json.loads(raw.decode('utf-8'))
        retrieved = datetime.fromisoformat(cached['retrieved_at'])
        if (retrieved.utcoffset() is None or retrieved > current
                or cached['attribution'] != ATTRIBUTION or cached['terms_url'] != TERMS
                or cached['source_url'] != SOURCE_PAGE or not _matches_latest(db, cached)
                or date.fromisoformat(cached['latest_vintage']) > retrieved.astimezone(timezone.utc).date()):
            raise ValueError('invalid_cache')
        count = db.execute('SELECT COUNT(*) FROM gscpi_observations').fetchone()[0]
        age = current - retrieved.astimezone(timezone.utc)
        latest = cached['latest_rows'][-1]
        return {'status': 'available' if age.total_seconds() <= POLICY.max_cache_age_hours * 3600 else 'stale',
                'latest_vintage': cached['latest_vintage'],
                'retrieved_at': retrieved.isoformat(), 'vintage_observations': count,
                'latest_count': len(cached['latest_rows']),
                'latest_value': latest['value'], 'latest_observation': latest['observation_date'],
                'attribution': ATTRIBUTION, 'terms_url': TERMS}
    except (OSError, ValueError, KeyError, TypeError, OverflowError, RecursionError, sqlite3.Error):
        return {'status': 'unconfigured', 'source': source}


def refresh_pilot(db, cache_path, *, opener=None, clock=None):
    """Fetch, then atomically record the latest vintage; caller owns DB lifecycle."""
    snapshot = fetch_pilot(db, opener=opener, clock=clock)
    store_snapshot(db, snapshot, cache_path)
    return snapshot
