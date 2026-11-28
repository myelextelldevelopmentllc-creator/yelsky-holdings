"""Fixed World Bank annual population pilot; disabled until endpoint review.

This module is opt-in and cannot change the SEC refresh or existing snapshots.
"""
from datetime import datetime, timezone

from research.provider_control import EndpointPolicy, ProviderBlocked
from research.provider_transport import RequestReview, TransportFailure, fetch_json

ENDPOINT = 'https://api.worldbank.org/v2/country/USA/indicator/SP.POP.TOTL'
POLICY = EndpointPolicy(
    'world-bank-wdi-us-population-v1', 'World Bank', ENDPOINT,
    'internal_research', '', datetime(2026, 11, 28, tzinfo=timezone.utc),
    1)  # Explicitly disabled and expired until a reviewed rights decision.
REVIEW = RequestReview(POLICY.policy_id, POLICY.source, 'candidate-v1',
                       ('format', 'per_page'), 32768, 5, 1)
QUERY = {'format': 'json', 'per_page': '10'}


def normalize(payload, *, retrieved_at):
    """Require exact country, indicator and annual period; preserve missing data."""
    data = payload['data']
    if (not isinstance(data, list) or len(data) != 2
            or not isinstance(data[0], dict) or not isinstance(data[1], list)):
        raise ValueError('schema_mismatch')
    meta, records = data
    if (int(meta.get('page', 0)) != 1 or int(meta.get('pages', 0)) != 1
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
                       'source': 'World Bank', 'retrieved_at': retrieved_at,
                       'source_last_updated': meta.get('lastupdated'),
                       'revision': 'unavailable', 'status': 'missing' if value is None else 'available'})
    if len({r['period'] for r in output}) != len(output):
        raise ValueError('duplicate_period')
    return output


def run_pilot(db, *, policy=POLICY, opener=None, clock=None):
    """Return internal status. No raw payload or upstream exception is exported."""
    if policy.policy_id != POLICY.policy_id or policy.url != ENDPOINT:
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
