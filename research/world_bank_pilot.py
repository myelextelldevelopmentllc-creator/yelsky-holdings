"""Fixed, bounded World Bank annual population pilot.

This module is opt-in and cannot change the SEC refresh or existing snapshots.
"""
import json
import math
import re
from datetime import datetime, timezone
from pathlib import Path

from research.provider_control import EndpointPolicy, ProviderBlocked
from research.provider_transport import RequestReview, TransportFailure, fetch_json

ENDPOINT = 'https://api.worldbank.org/v2/country/USA/indicator/SP.POP.TOTL'
RIGHTS_URL = 'https://www.worldbank.org/ext/en/legal/terms-conditions/datasets'
METADATA_URL = 'https://databank.worldbank.org/metadataglossary/world-development-indicators/series/SP.POP.TOTL'
POLICY = EndpointPolicy(
    'world-bank-wdi-us-population-v1', 'World Bank', ENDPOINT,
    'internal_research', '', datetime(2026, 11, 28, tzinfo=timezone.utc), 1)
SAMPLE_POLICY = EndpointPolicy(
    'world-bank-wdi-us-population-sample-v1', 'World Bank', ENDPOINT,
    'internal_research',
    'One-off bounded development sample; source rights pending; no production storage or redistribution',
    datetime(2026, 12, 28, tzinfo=timezone.utc), 1,
    enabled=True, free_access_verified=True,
    allowed_query_parameters=('format', 'per_page', 'page'), max_page_size=10)
REVIEW = RequestReview(SAMPLE_POLICY.policy_id, SAMPLE_POLICY.source, 'sample-v1',
                       ('format', 'per_page', 'page'), 32768, 5, 1)
QUERY = {'format': 'json', 'per_page': '10', 'page': '1'}


def normalize(payload, *, retrieved_at):
    """Require exact country, indicator and annual period; preserve missing data."""
    data = payload.get('data') if isinstance(payload, dict) else None
    if (not isinstance(data, list) or len(data) != 2
            or not isinstance(data[0], dict) or not isinstance(data[1], list)):
        raise ValueError('schema_mismatch')
    meta, records = data
    def count(field):
        raw = meta.get(field)
        if type(raw) is int and 0 < raw <= 100000:
            return raw
        if isinstance(raw, str) and re.fullmatch(r'[0-9]{1,6}', raw) and 0 < int(raw) <= 100000:
            return int(raw)
        raise ValueError('incomplete_page')
    if (count('page') != 1 or count('pages') < 1 or not records
            or len(records) > SAMPLE_POLICY.max_page_size):
        raise ValueError('incomplete_page')
    output = []
    for row in records:
        if (not isinstance(row, dict) or row.get('countryiso3code') != 'USA'
                or not isinstance(row.get('indicator'), dict)
                or row['indicator'].get('id') != 'SP.POP.TOTL'
                or not isinstance(row.get('date'), str)
                or not re.fullmatch(r'[0-9]{4}', row['date'])
                or row['date'] == '0000' or 'value' not in row):
            raise ValueError('schema_mismatch')
        value = row.get('value')
        if value is not None and (type(value) not in (int, float) or
                                  value < 0 or (type(value) is float and not math.isfinite(value))):
            raise ValueError('invalid_value')
        output.append({'country': 'USA', 'indicator': 'SP.POP.TOTL',
                       'period': row['date'], 'value': value, 'unit': 'persons',
                       'source': 'World Bank', 'source_url': ENDPOINT,
                       'retrieved_at': retrieved_at,
                       'source_last_updated': meta.get('lastupdated'),
                       'attribution': 'The World Bank: World Development Indicators, SP.POP.TOTL.',
                       'license': 'Dataset-specific review required; series includes third-party source data',
                       'license_url': RIGHTS_URL, 'indicator_metadata_url': METADATA_URL,
                       'revision': 'unavailable', 'status': 'missing' if value is None else 'available'})
    if len({r['period'] for r in output}) != len(output):
        raise ValueError('duplicate_period')
    return output


def run_pilot(db, *, policy=POLICY, opener=None, clock=None, shared_budget=None):
    """Return internal status. No raw payload or upstream exception is exported."""
    if policy != SAMPLE_POLICY:
        return {'status': 'blocked', 'reason': 'policy_mismatch', 'source': 'World Bank'}
    try:
        if clock is None:
            from datetime import datetime, timezone
            clock = lambda: datetime.now(timezone.utc)
        review = REVIEW
        result = fetch_json(db, policy, review,
                            query={'format':'json','per_page':'10','page':'1'},
                            opener=opener, clock=clock, shared_budget=shared_budget)
        rows = normalize(result, retrieved_at=result['retrieved_at'])
        return {'status': 'available', 'source': 'World Bank', 'rows': rows,
                'retrieved_at': result['retrieved_at'], 'review_version': result['review_version'],
                'pages_total': int(result['data'][0]['pages'])}
    except ProviderBlocked as error:
        return {'status': 'blocked', 'reason': str(error), 'source': 'World Bank'}
    except (TransportFailure, ValueError):
        return {'status': 'unavailable', 'reason': 'provider_or_schema_failure',
                'source': 'World Bank'}


def refresh_pilot(db, cache_path, *, policy=POLICY, opener=None, clock=None, shared_budget=None):
    """Refresh one page into private research cache; failures preserve prior cache."""
    result = run_pilot(db, policy=policy, opener=opener, clock=clock, shared_budget=shared_budget)
    if result['status'] != 'available' or policy.policy_id != SAMPLE_POLICY.policy_id:
        return result
    meta_rows = db.execute('PRAGMA table_info(provider_pilot_observations)').fetchall()
    if not meta_rows:
        db.execute('CREATE TABLE provider_pilot_observations ('
                   'source TEXT NOT NULL,indicator TEXT NOT NULL,period TEXT NOT NULL,'
                   'value REAL,unit TEXT NOT NULL,source_url TEXT NOT NULL,'
                   'retrieved_at TEXT NOT NULL,source_last_updated TEXT,attribution TEXT NOT NULL,'
                   'license TEXT NOT NULL,license_url TEXT NOT NULL,status TEXT NOT NULL,'
                   'PRIMARY KEY(source,indicator,period))')
    with db:
        for row in result['rows']:
            db.execute('INSERT INTO provider_pilot_observations VALUES (?,?,?,?,?,?,?,?,?,?,?,?) '
                       'ON CONFLICT(source,indicator,period) DO UPDATE SET value=excluded.value,'
                       'unit=excluded.unit,source_url=excluded.source_url,retrieved_at=excluded.retrieved_at,'
                       'source_last_updated=excluded.source_last_updated,attribution=excluded.attribution,'
                       'license=excluded.license,license_url=excluded.license_url,status=excluded.status',
                       (row['source'], row['indicator'], row['period'], row['value'], row['unit'],
                        row['source_url'], row['retrieved_at'], row['source_last_updated'],
                        row['attribution'], row['license'], row['license_url'], row['status']))
    target = Path(cache_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(target.suffix + '.tmp')
    temporary.write_text(json.dumps(result, ensure_ascii=True, separators=(',', ':')),
                         encoding='utf-8')
    temporary.replace(target)
    return result


def candidate_policy():
    """Operational policy remains disabled until underlying dataset rights clear."""
    return POLICY


def sample_policy():
    """Bounded one-request sample policy; development verification only."""
    return SAMPLE_POLICY


def read_pilot_status(cache_path, *, now=None, max_age_hours=24):
    """Report cache freshness without network access; cache stays outside public UI."""
    path = Path(cache_path)
    try:
        if path.stat().st_size > 128_000:
            return {'status': 'unavailable', 'reason': 'cache_size_limit'}
        data = json.loads(path.read_text(encoding='utf-8'))
        retrieved = datetime.fromisoformat(data['retrieved_at'])
        current = now or datetime.now(timezone.utc)
        if retrieved.tzinfo is None or current.tzinfo is None:
            raise ValueError()
        age = (current.astimezone(timezone.utc)-retrieved.astimezone(timezone.utc)).total_seconds()/3600
        if age < 0 or age > max_age_hours:
            return {'status': 'stale', 'source': 'World Bank', 'age_hours': round(age, 2)}
        return {'status': 'available', 'source': 'World Bank', 'age_hours': round(age, 2),
                'retrieved_at': data['retrieved_at'], 'row_count': len(data['rows']),
                'indicator': 'SP.POP.TOTL', 'page': 1, 'pages_total': data.get('pages_total'),
                'license': data['rows'][0]['license'] if data['rows'] else None,
                'license_url': RIGHTS_URL, 'source_last_updated':
                data['rows'][0]['source_last_updated'] if data['rows'] else None}
    except (OSError, KeyError, TypeError, ValueError, json.JSONDecodeError):
        return {'status': 'unconfigured', 'source': 'World Bank'}


def pilot_status(db, cache_path, *, now=None, max_age_hours=24):
    status = read_pilot_status(cache_path, now=now, max_age_hours=max_age_hours)
    try:
        row = db.execute('SELECT COUNT(*),MAX(period),MAX(retrieved_at),MAX(source_last_updated) '
                         'FROM provider_pilot_observations WHERE source=? AND indicator=?',
                         ('World Bank', 'SP.POP.TOTL')).fetchone()
        status.update({'cached_rows': row[0], 'latest_period': row[1],
                       'latest_retrieved_at': row[2], 'source_last_updated': row[3]})
    except Exception:
        status.update({'cached_rows': 0, 'latest_period': None,
                       'latest_retrieved_at': None})
    return status
