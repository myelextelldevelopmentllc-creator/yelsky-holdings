"""Validate authoritative blueprint CSV relationships without provider access."""
import argparse
import csv
import json
from pathlib import Path
import re
from datetime import datetime

from research.provider_control import _url_allowed

TABLES = {
    'FEATURE_REGISTRY.csv': ('Feature ID', 'Feature', 'Status'),
    'FEATURE_SOURCE_COVERAGE.csv': ('Feature ID', 'Feature', 'Candidate module source pool'),
    'DATA_SOURCE_REGISTRY.csv': ('Source', 'URL'),
    'API_CREDENTIAL_REGISTRY.csv': ('Source', 'Credential reference(s) (names only)'),
    'PROVIDER_ENDPOINT_REGISTRY.csv': ('Policy ID', 'Source', 'Endpoint URL', 'Purpose',
        'Rights evidence', 'Review expires UTC', 'Daily requests', 'Enabled',
        'Free access verified', 'Method', 'Max response bytes', 'Timeout seconds',
        'Max cache age hours', 'Allowed query parameters', 'Max page size',
        'Cache visibility', 'Revision handling',
        'Public status fields', 'Review status'),
}


def validate_registry(root):
    root = Path(root)
    errors, tables = [], {}
    for filename, required in TABLES.items():
        rows = []
        try:
            with (root / filename).open(encoding='utf-8-sig', newline='') as stream:
                reader = csv.DictReader(stream)
                fields = reader.fieldnames or []
                if len(set(fields)) != len(fields) or not set(required) <= set(fields):
                    errors.append(f'{filename}: invalid columns')
                    tables[filename] = {}
                    continue
                for line, row in enumerate(reader, 2):
                    if None in row or any(value is None for value in row.values()):
                        errors.append(f'{filename}:{line}: invalid row width')
                        continue
                    if not row[required[0]].strip():
                        errors.append(f'{filename}:{line}: missing identity')
                        continue
                    rows.append(row)
        except (OSError, UnicodeError, csv.Error):
            errors.append(f'{filename}: unreadable CSV')
        index = {}
        for row in rows:
            key = row[required[0]]
            if key in index:
                errors.append(f'{filename}: duplicate identity {key}')
            index[key] = row
        if not index and not any(error.startswith(filename + ':') for error in errors):
            errors.append(f'{filename}: empty registry')
        tables[filename] = index
    features = tables['FEATURE_REGISTRY.csv']
    coverage = tables['FEATURE_SOURCE_COVERAGE.csv']
    sources = tables['DATA_SOURCE_REGISTRY.csv']
    credentials = tables['API_CREDENTIAL_REGISTRY.csv']
    endpoints = tables['PROVIDER_ENDPOINT_REGISTRY.csv']
    for left, right, label in [(features, coverage, 'feature/coverage'),
                                (sources, credentials, 'source/access')]:
        if left.keys() != right.keys():
            errors.append(f'{label}: identity sets differ')
    for key, row in features.items():
        if not re.fullmatch(r'YEL-[A-Z]+-\d{3}', key):
            errors.append(f'invalid feature ID: {key}')
        if key in coverage and row['Feature'] != coverage[key]['Feature']:
            errors.append(f'feature name mismatch: {key}')
    for key, row in coverage.items():
        for source in row['Candidate module source pool'].split(';'):
            if source.strip() and source.strip() not in sources:
                errors.append(f'{key}: unknown candidate source {source.strip()}')
    for policy_id, row in endpoints.items():
        source = row['Source']
        if source not in sources or source not in credentials:
            errors.append(f'{policy_id}: source/access registration missing')
        if not _url_allowed(row['Endpoint URL']):
            errors.append(f'{policy_id}: unsafe endpoint URL')
        if row['Method'] not in ('GET', 'POST'):
            errors.append(f'{policy_id}: method must be GET or POST')
        if row['Review status'] not in ('approved', 'pending', 'blocked'):
            errors.append(f'{policy_id}: invalid review status')
        if row['Enabled'].lower() not in ('true', 'false') or row['Free access verified'].lower() not in ('true', 'false'):
            errors.append(f'{policy_id}: invalid policy boolean')
        if row['Enabled'].lower() == 'true' and (
                row['Review status'] != 'approved' or row['Free access verified'].lower() != 'true'
                or not row['Rights evidence'].strip()):
            errors.append(f'{policy_id}: enabled policy lacks approved free rights evidence')
        try:
            expires = datetime.fromisoformat(row['Review expires UTC'].replace('Z', '+00:00'))
            if expires.tzinfo is None or expires.utcoffset() is None:
                raise ValueError()
            daily, byte_limit, timeout, cache_age, max_page = (int(row['Daily requests']),
                int(row['Max response bytes']), int(row['Timeout seconds']),
                int(row['Max cache age hours']), int(row['Max page size']))
            if (not 1 <= daily <= 100 or not 1024 <= byte_limit <= 10_000_000
                    or not 1 <= timeout <= 30 or not 1 <= cache_age <= 8760
                    or not 1 <= max_page <= 100):
                raise ValueError()
        except ValueError:
            errors.append(f'{policy_id}: invalid expiry or request limits')
        query_parameters = [x.strip() for x in row['Allowed query parameters'].split(';') if x.strip()]
        if (len(set(query_parameters)) != len(query_parameters)
                or any(not re.fullmatch(r'[A-Za-z][A-Za-z0-9_.\[\]-]*', x)
                       for x in query_parameters)):
            errors.append(f'{policy_id}: invalid query parameter allowlist')
        if row['Method'] == 'POST' and query_parameters:
            errors.append(f'{policy_id}: POST policy cannot allow query parameters')
        if row['Cache visibility'] not in ('private', 'public_with_attribution'):
            errors.append(f'{policy_id}: invalid cache visibility')
        if not row['Purpose'].strip() or not row['Revision handling'].strip() or not row['Public status fields'].strip():
            errors.append(f'{policy_id}: incomplete runtime policy metadata')
    return {'status': 'invalid' if errors else 'valid', 'errors': errors,
            'features': len(features), 'coverage_rows': len(coverage),
            'sources': len(sources), 'access_rows': len(credentials),
            'endpoint_policies': len(endpoints),
            'scope': 'Registry consistency only; not runtime or provider readiness.'}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path('docs/blueprint'))
    args = parser.parse_args(argv)
    result = validate_registry(args.root)
    print(json.dumps(result, indent=2))
    return int(result['status'] != 'valid')


if __name__ == '__main__':
    raise SystemExit(main())
