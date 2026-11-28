"""Fixed, bounded World Bank annual population pilot.

This module is opt-in and cannot change the SEC refresh or existing snapshots.
"""
import json
from datetime import datetime, timezone
from pathlib import Path

from research.provider_control import EndpointPolicy, ProviderBlocked
from research.provider_transport import RequestReview, TransportFailure, fetch_json

ENDPOINT = 'https://api.worldbank.org/v2/country/USA/indicator/SP.POP.TOTL'
RIGHTS_URL = 'https://www.worldbank.org/ext/en/legal/terms-conditions/datasets'
METADATA_URL = 'https://databank.worldbank.org/metadataglossary/world-development-indicators/series/SP.POP.TOTL'
POLICY = EndpointPolicy(
    'world-bank-wdi-us-population-v1', 'World Bank', ENDPOINT,
    'internal_research', 'World Bank dataset terms and SP.POP.TOTL metadata; third-party inputs must be reviewed',
    datetime(2026, 12, 28, tzinfo=timezone.utc), 1,
    enabled=True, free_access_verified=True)
REVIEW = RequestReview(POLICY.policy_id, POLICY.source, 'candidate-v1',
                       ('format', 'per_page', 'page'), 32768, 5, 1)
QUERY = {'format': 'json', 'per_page': '10', 'page': '1'}


def normalize(payload, *, retrieved_at):
    """Require exact country, indicator and annual period; preserve missing data."""
    data = payload['data']
    if (not isinstance(data, list) or len(data) != 2
            or not isinstance(data[0], dict) or not isinstance(data[1], list)):
        raise ValueError('schema_mismatch')
    meta, records = data
    if (int(meta.get('page', 0)) != 1 or int(meta.get('pages', 0)) < 1
            or len(records) > 10):
        raise ValueError('incomplete_page')
    output = []
    for row in records:
        if (not isinstance(row, dict) or row.get('countryiso3code') != 'USA'
                or not isinstance(row.get('indicator'), dict)
                or row['indicator'].get('id') != 'SP.POP.TOTL'
                or not isinstance(row.get('date'), str)
                or len(row['date']) != 4 or not row['date'].isdigit()):
            raise ValueError('schema_mismatch')
        value = row.get('value')
        if value is not None and (type(value) not in (int, float) or
                                  value < 0 or value != value):
            raise ValueError('invalid_value')
        output.append({'country': 'USA', 'indicator': 'SP.POP.TOTL',
                       'period': row['date'], 'value': value, 'unit': 'persons',
                       'source': 'World Bank WDI', 'source_url': ENDPOINT,
                       'retrieved_at': retrieved_at,
                       'source_last_updated': meta.get('lastupdated'),
                       'attribution': 'The World Bank: World Development Indicators, SP.POP.TOTL. Underlying source institutions include UN Population Division, national statistical offices, Eurostat and UN Statistics Division. Changes made: normalized to annual rows.',
                       'license': 'World Bank Dataset Terms (CC BY 4.0 by default; indicator metadata and third-party source terms govern exceptions)',
                       'license_url': RIGHTS_URL, 'indicator_metadata_url': METADATA_URL,
                       'revision': 'unavailable', 'status': 'missing' if value is None else 'available'})
    if len({r['period'] for r in output}) != len(output):
        raise ValueError('duplicate_period')
    return output


def run_pilot(db, *, policy=POLICY, opener=None, clock=None):
    """Return internal status. No raw payload or upstream exception is exported."""
    if policy.policy_id != POLICY.policy_id or policy.url != ENDPOINT or not policy.enabled:
        return {'status': 'blocked', 'reason': 'policy_mismatch', 'source': 'World Bank'}
    try:
        result = fetch_json(db, policy, REVIEW, query=QUERY, opener=opener, clock=clock)
        rows = normalize(result, retrieved_at=result['retrieved_at'])
        return {'status': 'available', 'source': 'World Bank', 'rows': rows,
                'retrieved_at': result['retrieved_at'], 'review_version': result['review_version']}
    except ProviderBlocked as error:
        return {'status': 'blocked', 'reason': str(error), 'source': 'World Bank'}
    except (TransportFailure, ValueError):
        return {'status': 'unavailable', 'reason': 'provider_or_schema_failure',
                'source': 'World Bank'}


def refresh_pilot(db, cache_path, *, policy=POLICY, opener=None, clock=None):
    """Refresh one page into private research cache; failures preserve prior cache."""
    result = run_pilot(db, policy=policy, opener=opener, clock=clock)
    if result['status'] != 'available':
        return result
    target = Path(cache_path)
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_suffix(target.suffix + '.tmp')
    temporary.write_text(json.dumps(result, ensure_ascii=True, separators=(',', ':')),
                         encoding='utf-8')
    temporary.replace(target)
    return result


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
