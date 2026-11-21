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

class PriceProviderError(RuntimeError):
    def __init__(self, message, status, http_status=None):
        super().__init__(message)
        self.status, self.http_status = status, http_status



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
            if error.code == 403:
                # Only an explicit date/timeframe denial permits looking back.
                # Do not retry an invalid key or generic endpoint entitlement denial.
                try:
                    body = json.loads(error.read(16384))
                    message = str(body.get('message', '')).lower() if isinstance(body, dict) else ''
                except (OSError, ValueError, TypeError):
                    message = ''
                # Stocks Basic has returned 403 for the just-closed session while
                # granting the preceding session with the same key. Permit one
                # conservative prior-weekday probe on an otherwise generic 403.
                # Never do this for an explicit invalid-key or endpoint denial.
                timeframe = any(term in message for term in ('data timeframe', 'time frame', 'data recency', 'recent data'))
                forbidden = any(term in message for term in ('invalid key', 'invalid api', 'api key', 'not authorized', 'endpoint', 'subscription', 'permission'))
                if (timeframe or (not forbidden and attempt == 0)) and attempt < 4:
                    day -= timedelta(days=1)
                    while day.weekday() >= 5:
                        day -= timedelta(days=1)
                    continue
            if error.code in (401, 402, 403):
                raise PriceProviderError('Massive denied daily-bar access. Verify the key and endpoint entitlement. Recent-session availability can also depend on the plan; do not upgrade automatically.', 'access_denied', error.code) from None
            if error.code == 429:
                raise PriceProviderError('Massive rate limit reached; retry later.', 'rate_limited', 429) from None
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
                volume = record.get('v')
                if (isinstance(volume, bool) or not isinstance(volume, (int, float))
                        or not math.isfinite(volume) or volume < 0):
                    volume = None
                prices[ticker] = {'close': close, 'as_of': day.isoformat(), 'source': SOURCE,
                                  'adjustment_policy': 'unadjusted', 'currency': 'USD',
                                  'volume_shares': volume}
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
                or quote.get('adjustment_policy') != 'unadjusted'
                or (quote.get('volume_shares') is not None and
                    (isinstance(quote['volume_shares'], bool) or
                     not isinstance(quote['volume_shares'], (int, float)) or
                     not math.isfinite(quote['volume_shares']) or quote['volume_shares'] < 0))):
            raise ValueError('Invalid price record in the end-of-day cache')
    return result


def read_price_status(path: Path, as_of: str) -> dict:
    if not Path(path).exists():
        return {'status': 'not_recorded'}
    data = json.loads(Path(path).read_text(encoding='utf-8'))
    if data.get('decision_date') != as_of:
        return {'status': 'not_recorded'}
    return {key: data.get(key) for key in ('status', 'provider_status', 'http_status', 'price_date', 'symbols', 'message', 'retrieved_at_utc')}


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
    p.add_argument('--allow-unavailable', action='store_true', help='Continue with validated prior prices or explicit unavailability on provider denial/network failure')
    args = p.parse_args()
    key = os.getenv('MASSIVE_API_KEY', '')
    status = {'decision_date': args.as_of, 'retrieved_at_utc': datetime.now(timezone.utc).isoformat()}
    try:
        result = fetch_eod(key, args.out, args.as_of)
        status.update(status='available', price_date=result['as_of'], symbols=len(result['prices']))
    except (OSError, ValueError, RuntimeError, KeyError) as error:
        # Malformed/invalid price payloads remain hard failures; do not hide corruption.
        provider_failure = isinstance(error, RuntimeError)
        if not args.allow_unavailable or not provider_failure:
            print(f'Price refresh failed: {error}')
            return 1
        try:
            result = read_eod(args.out, args.as_of)
        except (OSError, ValueError, KeyError, TypeError):
            print('Price refresh failed: previous price cache is invalid; keeping the deployed site.')
            return 1
        status.update(status='cached' if result else 'unavailable',
                      provider_status=getattr(error, 'status', 'unavailable'),
                      http_status=getattr(error, 'http_status', None),
                      price_date=result['as_of'] if result else None,
                      symbols=len(result['prices']) if result else 0,
                      message=str(error))
        # Only fixed provider diagnostics reach public files; no raw responses/keys.
        print('::warning::' + str(error) + (' Using dated prior prices.' if result else ' Prices will be unavailable.'))
    status_path = args.out.with_name('massive-status.json')
    status_path.parent.mkdir(parents=True, exist_ok=True)
    status_path.write_text(json.dumps(status), encoding='utf-8')
    print(json.dumps(status))
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
