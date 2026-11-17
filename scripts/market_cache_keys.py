"""Stable cache identifiers without embedding comma-separated provider settings."""
import hashlib
import json
import os
from datetime import datetime, timezone


def cache_keys(symbols, request_budget, *, now=None):
    now = now or datetime.now(timezone.utc)
    # Preserve selection order: it determines priority when the request budget is small.
    normalized = list(dict.fromkeys(s.strip().upper() for s in symbols.split(',') if s.strip()))[:20]
    payload = json.dumps({'symbols': normalized, 'request_budget': str(request_budget)}, sort_keys=True)
    return {'day': now.astimezone(timezone.utc).date().isoformat(),
            'research_hash': hashlib.sha256(payload.encode()).hexdigest()[:24]}


if __name__ == '__main__':
    values = cache_keys(os.getenv('FMP_RESEARCH_SYMBOLS', 'AAPL,MSFT,GOOG'),
                        os.getenv('FMP_RESEARCH_MAX_REQUESTS', '30'))
    with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as file:
        for key, value in values.items():
            file.write(f'{key}={value}\n')
