"""Optional selected-symbol Massive adjusted daily bars with explicit provenance."""
from __future__ import annotations

import json
import math
import os
import re
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from .providers import save_json, read_snapshot

SYMBOL = re.compile(r'^[A-Z0-9.\-]{1,16}$')


def normalize_bars(payload, symbol, cutoff):
    if not isinstance(payload, dict) or not isinstance(payload.get('results'), list):
        raise ValueError('Historical provider response has no daily bars')
    points = {}
    for item in payload['results'][:5000]:
        if not isinstance(item, dict) or isinstance(item.get('t'), bool) or not isinstance(item.get('t'), (int, float)):
            continue
        try:
            day = datetime.fromtimestamp(item['t'] / 1000, timezone.utc).date().isoformat()
            close = float(item['c'])
        except (KeyError, ValueError, TypeError, OverflowError):
            continue
        if day > cutoff or not math.isfinite(close) or close <= 0:
            continue
        points[day] = {'date': day, 'value': close}
    ordered = [points[day] for day in sorted(points)]
    if len(ordered) < 2:
        raise ValueError('Too few valid dated closes')
    return {'symbol': symbol, 'source': 'Massive daily aggregates',
            'adjustment': 'split', 'adjustment_note': 'Provider adjusted=true; corporate actions not independently reconciled',
            'verified': False, 'points': ordered}


def fetch_history(key, path, symbols, *, as_of=None, opener=urlopen, sleep=time.sleep,
                  max_symbols=5):
    as_of = as_of or datetime.now(timezone.utc).date().isoformat()
    cutoff = date.fromisoformat(as_of) - timedelta(days=1)
    start = cutoff - timedelta(days=370)
    selected = list(dict.fromkeys(symbol.strip().upper() for symbol in symbols if symbol.strip()))[:max_symbols]
    if any(not SYMBOL.fullmatch(symbol) for symbol in selected):
        raise ValueError('Invalid history symbol')
    existing = read_snapshot(Path(path), hours=36)
    if (existing.get('status') == 'available' and existing.get('as_of') == as_of
            and set(existing.get('symbols', [])) == set(selected)):
        return existing
    if not key:
        return {'status': 'unconfigured', 'as_of': as_of, 'symbols': selected, 'series': {}, 'failures': {}}
    series, failures = {}, {}
    for index, symbol in enumerate(selected):
        if index:
            sleep(13)
        url = (f'https://api.massive.com/v2/aggs/ticker/{symbol}/range/1/day/'
               f'{start.isoformat()}/{cutoff.isoformat()}?adjusted=true&sort=asc&limit=5000')
        try:
            with opener(Request(url, headers={'Authorization': 'Bearer ' + key,
                                             'Accept': 'application/json'}), timeout=40) as response:
                raw = response.read(4 * 1024 * 1024 + 1)
            if len(raw) > 4 * 1024 * 1024:
                raise ValueError('Historical response too large')
            series[symbol] = normalize_bars(json.loads(raw), symbol, cutoff.isoformat())
        except (HTTPError, URLError, ValueError, TypeError, json.JSONDecodeError) as error:
            failures[symbol] = ('access_denied' if isinstance(error, HTTPError) and error.code in (401, 402, 403)
                                else 'unavailable')
    result = {'status': 'available' if len(series) == len(selected) and series else
              'partial' if series else 'unavailable', 'as_of': as_of,
              'retrieved_at_utc': datetime.now(timezone.utc).isoformat(),
              'symbols': selected, 'series': series, 'failures': failures}
    save_json(path, result)
    return result


def main():
    key = os.getenv('MASSIVE_API_KEY', '')
    symbols = os.getenv('MASSIVE_HISTORY_SYMBOLS', 'AAPL,MSFT,GOOG').split(',')
    result = fetch_history(key, Path('data/raw/market/massive-history.json'), symbols)
    print(json.dumps({'status': result['status'], 'available': len(result.get('series', {})),
                      'requested': len(result['symbols']), 'failures': result.get('failures', {})}))
    return 0


if __name__ == '__main__':
    sys.exit(main())
