"""Vintage-preserving New York Fed Global Supply Chain Pressure Index pilot."""
import csv
from datetime import date, datetime, timedelta, timezone
import io
from pathlib import Path
import json
import sqlite3
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

from research.provider_control import EndpointPolicy, ProviderBlocked, reserve_request

MAX_AGE_HOURS = 24 * 7

URL = 'https://www.newyorkfed.org/medialibrary/research/interactives/data/gscpi/gscpi_interactive_data.csv'
TERMS = 'https://www.newyorkfed.org/privacy/termsofuse'
SOURCE_PAGE = 'https://www.newyorkfed.org/research/policy/gscpi'
POLICY = EndpointPolicy(
    'nyfed-gscpi-v1', 'New York Fed GSCPI', URL, 'internal_research',
    'New York Fed Terms of Use: business use/distribution permitted with retained source identifiers and attribution; modifications labeled',
    datetime(2026, 12, 28, tzinfo=timezone.utc), 1,
    enabled=True, free_access_verified=True)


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
            value = float(raw_value)
            if value != value or abs(value) == float('inf'):
                raise ValueError('invalid_value')
            rows.append({'observation_date': observation, 'vintage_date': vintage,
                         'value': value, 'series': 'GSCPI'})
    if not rows:
        raise ValueError('empty_series')
    latest_vintage = max(vintages)
    latest = [r for r in rows if r['vintage_date'] == latest_vintage]
    if not latest:
        raise ValueError('empty_latest_vintage')
    return {'rows': rows, 'latest_rows': latest, 'latest_vintage': latest_vintage,
            'retrieved_at': retrieved_at, 'source_updated': latest_vintage,
            'source': 'Federal Reserve Bank of New York',
            'attribution': 'Federal Reserve Bank of New York, Global Supply Chain Pressure Index, https://www.newyorkfed.org/research/policy/gscpi. Normalized from the vintage matrix; historical revisions retained.',
            'terms_url': TERMS, 'source_url': SOURCE_PAGE}


def fetch_pilot(db, *, opener=None, clock=None):
    """One bounded request. No retries; daily reservation is charged on failure."""
    now = clock() if clock else datetime.now(timezone.utc)
    reserve_request(db, POLICY, url=URL, purpose='internal_research', now=now)
    opener = opener or build_opener(_NoRedirect()).open
    try:
        request = Request(URL, headers={'Accept':'text/csv', 'User-Agent':'Yelsky research contact data@yelskyholdings.org'})
        with opener(request, timeout=8) as response:
            if response.getcode() != 200:
                raise ProviderBlocked('http_status')
            if response.headers.get('Content-Type','').split(';')[0].lower() != 'text/csv':
                raise ProviderBlocked('content_type')
            raw=response.read(2_000_001)
        if len(raw)>2_000_000:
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
    with db:
        db.executemany('INSERT INTO gscpi_observations VALUES (?,?,?,?) '
                       'ON CONFLICT(observation_date,vintage_date) DO UPDATE SET value=excluded.value,retrieved_at=excluded.retrieved_at',
                       [(r['observation_date'],r['vintage_date'],r['value'],snapshot['retrieved_at']) for r in snapshot['rows']])
    target=Path(cache_path);target.parent.mkdir(parents=True,exist_ok=True)
    temp=target.with_suffix(target.suffix+'.tmp')
    temp.write_text(json.dumps({'latest_rows':snapshot['latest_rows'],'latest_vintage':snapshot['latest_vintage'],
        'retrieved_at':snapshot['retrieved_at'],'attribution':snapshot['attribution'],
        'terms_url':snapshot['terms_url'],'source_url':snapshot['source_url']},separators=(',',':')),encoding='utf-8')
    temp.replace(target)


def status(db, cache_path):
    try:
        if not POLICY.enabled or not POLICY.free_access_verified:
            return {'status':'blocked','source':'New York Fed GSCPI','reason':'policy_disabled'}
        if datetime.now(timezone.utc) >= POLICY.expires_at:
            return {'status':'blocked','source':'New York Fed GSCPI','reason':'review_expired'}
        cached=json.loads(Path(cache_path).read_text(encoding='utf-8'))
        if Path(cache_path).stat().st_size > 2_000_000:
            return {'status':'unavailable','source':'New York Fed GSCPI','reason':'cache_size_limit'}
        count=db.execute('SELECT COUNT(*) FROM gscpi_observations').fetchone()[0]
        retrieved = datetime.fromisoformat(cached['retrieved_at'])
        now = datetime.now(timezone.utc)
        if retrieved.tzinfo is None:
            raise ValueError('timezone_required')
        age = (now - retrieved.astimezone(timezone.utc)).total_seconds()/3600
        return {'status':'available' if 0 <= age <= MAX_AGE_HOURS else 'stale',
                'latest_vintage':cached['latest_vintage'],
                'retrieved_at':cached['retrieved_at'],'vintage_observations':count,
                'latest_count':len(cached['latest_rows']),
                'latest_value':cached['latest_rows'][-1]['value'],
                'latest_observation':cached['latest_rows'][-1]['observation_date'],
                'attribution':cached['attribution'],'terms_url':cached['terms_url']}
    except (OSError,ValueError,KeyError,TypeError,sqlite3.Error):
        return {'status':'unconfigured','source':'New York Fed GSCPI'}


def refresh_pilot(db, cache_path, *, opener=None, clock=None):
    """Fetch, then atomically record the latest vintage; caller owns DB lifecycle."""
    snapshot = fetch_pilot(db, opener=opener, clock=clock)
    store_snapshot(db, snapshot, cache_path)
    return snapshot
