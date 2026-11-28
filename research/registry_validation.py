"""Validate authoritative blueprint CSV relationships without provider access."""
import argparse
import csv
import json
from pathlib import Path
import re

TABLES = {
    'FEATURE_REGISTRY.csv': ('Feature ID', 'Feature', 'Status'),
    'FEATURE_SOURCE_COVERAGE.csv': ('Feature ID', 'Feature', 'Candidate module source pool'),
    'DATA_SOURCE_REGISTRY.csv': ('Source', 'URL'),
    'API_CREDENTIAL_REGISTRY.csv': ('Source', 'Credential reference(s) (names only)'),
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
    return {'status': 'invalid' if errors else 'valid', 'errors': errors,
            'features': len(features), 'coverage_rows': len(coverage),
            'sources': len(sources), 'access_rows': len(credentials),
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
