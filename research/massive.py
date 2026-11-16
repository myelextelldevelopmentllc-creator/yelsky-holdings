"""Server-side Massive end-of-day prices. Never serialize authentication headers."""
from __future__ import annotations
import argparse
import json
import math
import os
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

SOURCE = 'Massive grouped daily bars'


def fetch_eod(key: str, cache: Path, as_of: str, *, opener=urlopen, sleep=time.sleep) -> dict:
    cutoff = date.fromisoformat(as_of)
    if not key:
        raise ValueError('Configure MASSIVE_API_KEY securely before requesting prices')
    # Exclude the decision date: Basic is EOD, not an intraday price service.
    day = cutoff - timedelta(days=1)
    while day.weekday() >= 5:
        day -= timedelta(days=1)
    cache = Path(cache)
    if cache.exists():
        saved = read_eod(cache, as_of)
        if saved and saved.get('requested_session') == day.isoformat():
            return saved
    requested = day.isoformat()
    for attempt in range(5):
        if attempt:
            sleep(13)  # <= 5 calls in any 60-second window for this job.
        url = f'https://api.massive.com/v2/aggs/grouped/locale/us/market/stocks/{day.isoformat()}?adjusted=false&include_otc=false'
        request = Request(url, headers={'Authorization': f'Bearer {key}', 'Accept': 'application/json'})
        try:
            with opener(request, timeout=60) as response:
                raw = response.read(32 * 1024 * 1024 + 1)
            if len(raw) > 32 * 1024 * 1024:
                raise ValueError('Massive daily response exceeded its size budget')
            payload = json.loads(raw)
        except HTTPError as error:
            if error.code in (401, 403):
                raise RuntimeError('Massive denied daily-bar access. Check the key and Basic endpoint entitlement; do not upgrade automatically.') from None
            if error.code == 429:
                raise RuntimeError('Massive rate limit reached; retain the previous site and retry later.') from None
            raise RuntimeError(f'Massive daily request failed with HTTP {error.code}') from None
        except (URLError, TimeoutError, json.JSONDecodeError):
            raise RuntimeError('Massive daily response could not be retrieved or decoded') from None
        if not isinstance(payload, dict) or payload.get('status') not in ('OK', 'DELAYED'):
            raise ValueError('Massive returned an unsuccessful daily-bar response')
        records = payload.get('results', [])
        if not isinstance(records, list):
            raise ValueError('Massive daily results must be a list')
        if records:
            prices = {}
            for record in records:
                if not isinstance(record, dict):
                    raise ValueError('Massive returned an invalid daily record')
                ticker, close = record.get('T'), record.get('c')
                if (not isinstance(ticker, str) or not ticker or isinstance(close, bool)
                        or not isinstance(close, (int, float)) or not math.isfinite(close) or close <= 0):
                    raise ValueError('Massive returned an invalid daily price')
                if ticker in prices:
                    raise ValueError('Massive returned duplicate ticker prices')
                prices[ticker] = {'close': close, 'as_of': day.isoformat(), 'source': SOURCE,
                                  'adjustment_policy': 'unadjusted', 'currency': 'USD'}
            result = {'source': SOURCE, 'mode': 'end_of_day', 'requested_session': requested,
                      'as_of': day.isoformat(), 'retrieved_at_utc': datetime.now(timezone.utc).isoformat(),
                      'prices': prices}
            cache.parent.mkdir(parents=True, exist_ok=True)
            temporary = cache.with_suffix('.tmp')
            temporary.write_text(json.dumps(result, separators=(',', ':')), encoding='utf-8')
            temporary.replace(cache)
            return result
        day -= timedelta(days=1)
        while day.weekday() >= 5:
            day -= timedelta(days=1)
    raise ValueError('No daily prices found in five preceding weekday sessions')


def read_eod(path: Path, as_of: str) -> dict | None:
    if not Path(path).exists():
        return None
    result = json.loads(Path(path).read_text(encoding='utf-8'))
    stamp = date.fromisoformat(result['as_of'])
    age = (date.fromisoformat(as_of) - stamp).days
    if not 1 <= age <= 7:
        return None
    if result.get('mode') != 'end_of_day' or not isinstance(result.get('prices'), dict):
        raise ValueError('Invalid end-of-day cache format')
    for ticker, quote in result['prices'].items():
        close = quote.get('close') if isinstance(quote, dict) else None
        if (not isinstance(ticker, str) or not ticker or isinstance(close, bool)
                or not isinstance(close, (int, float)) or not math.isfinite(close) or close <= 0
                or quote.get('as_of') != result['as_of'] or quote.get('currency') != 'USD'
                or quote.get('adjustment_policy') != 'unadjusted'):
            raise ValueError('Invalid price record in the end-of-day cache')
    return result


def import_eod(db, snapshot: dict) -> dict:
    from .database import sync_securities
    row = db.execute("SELECT snapshot_id FROM listing_snapshots ORDER BY created_at DESC,snapshot_id DESC LIMIT 1").fetchone()
    if row is None:
        raise ValueError("Build the security universe before importing prices")
    sync_securities(db, row[0])
    staged = []
    ambiguous = []
    for ticker, quote in snapshot["prices"].items():
        matches = db.execute("SELECT security_id FROM securities WHERE ticker=? AND last_seen_snapshot_id=?", (ticker, row[0])).fetchall()
        if len(matches) > 1:
            ambiguous.append(ticker)
        elif len(matches) == 1:
            staged.append((matches[0][0], quote["as_of"], SOURCE, quote["close"], None, "unadjusted", snapshot["retrieved_at_utc"]))
    db.executemany("INSERT INTO prices VALUES(?,?,?,?,?,?,?) ON CONFLICT(security_id,price_date,source) DO UPDATE SET raw_close=excluded.raw_close,retrieved_at=excluded.retrieved_at", staged)
    return {"rows": len(staged), "ambiguous_tickers": ambiguous, "price_date": snapshot["as_of"]}


def main() -> int:
    p = argparse.ArgumentParser(description='Download dated Basic-plan EOD prices server-side')
    p.add_argument('--out', type=Path, default=Path('data/raw/market/massive-eod.json'))
    p.add_argument('--as-of', default=date.today().isoformat())
    args = p.parse_args()
    try:
        result = fetch_eod(os.getenv('MASSIVE_API_KEY', ''), args.out, args.as_of)
    except (OSError, ValueError, RuntimeError, KeyError) as error:
        print(f'Price refresh failed: {error}')
        return 1
    print(json.dumps({'source': result['source'], 'price_date': result['as_of'], 'symbols': len(result['prices'])}))
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
