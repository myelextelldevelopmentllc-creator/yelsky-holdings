"""Optional link-only Massive news snapshots, with graceful unavailable states."""
from __future__ import annotations
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

SOURCE = 'Massive stock news'
PATH = Path('data/raw/market/massive-news.json')


def fetch_news(key: str, output: Path, *, opener=urlopen, now=None) -> dict:
    now = now or datetime.now(timezone.utc)
    result = {'provider': SOURCE, 'retrieved_at_utc': now.isoformat(),
              'cadence': 'hourly snapshot', 'status': 'unconfigured', 'items': []}
    if key:
        request = Request('https://api.massive.com/v2/reference/news?limit=100&order=desc&sort=published_utc',
                          headers={'Authorization': f'Bearer {key}', 'Accept': 'application/json'})
        try:
            with opener(request, timeout=30) as response:
                raw = response.read(2 * 1024 * 1024 + 1)
            if len(raw) > 2 * 1024 * 1024:
                raise ValueError('oversized')
            payload = json.loads(raw)
            if not isinstance(payload, dict) or payload.get('status') not in ('OK', 'DELAYED') or not isinstance(payload.get('results'), list):
                raise ValueError('invalid')
            seen = set()
            for item in payload['results'][:100]:
                if not isinstance(item, dict):
                    continue
                url = item.get('article_url', '')
                parsed = urlparse(url) if isinstance(url, str) else None
                title = item.get('title')
                if (not parsed or parsed.scheme != 'https' or not parsed.netloc or parsed.username or parsed.password
                        or key in url or url in seen or not isinstance(title, str) or not title.strip()):
                    continue
                try:
                    stamp = datetime.fromisoformat(item['published_utc'].replace('Z', '+00:00'))
                    if stamp.tzinfo is None or stamp > now + timedelta(minutes=5) or stamp < now - timedelta(days=14):
                        continue
                except (ValueError, KeyError, AttributeError, TypeError):
                    continue
                publisher = item.get('publisher') or {}
                name = publisher.get('name', 'Publisher not supplied') if isinstance(publisher, dict) else 'Publisher not supplied'
                tickers = item.get('tickers', [])
                tickers = tickers if isinstance(tickers, list) else []
                result['items'].append({'title': title.replace(key, '[redacted]')[:500], 'url': url,
                                        'publisher': str(name).replace(key, '[redacted]')[:120],
                                        'published_at_utc': stamp.astimezone(timezone.utc).isoformat(),
                                        'tickers': [t for t in tickers if isinstance(t, str) and re.fullmatch(r'[A-Z0-9][A-Z0-9.\-]{0,15}', t)][:20]})
                seen.add(url)
            result['items'].sort(key=lambda item: item['published_at_utc'], reverse=True)
            result['status'] = 'available' if result['items'] else 'empty'
        except HTTPError as error:
            result['status'] = 'access_denied' if error.code in (401, 403) else 'rate_limited' if error.code == 429 else 'unavailable'
        except (OSError, URLError, ValueError, TimeoutError):
            result['status'] = 'unavailable'
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix('.tmp')
    temporary.write_text(json.dumps(result, ensure_ascii=True, separators=(',', ':')), encoding='utf-8')
    temporary.replace(output)
    return result


def read_news(path: Path, *, now=None) -> dict:
    now = now or datetime.now(timezone.utc)
    fallback = {'provider': SOURCE, 'status': 'unconfigured', 'items': [], 'cadence': 'hourly snapshot'}
    try:
        if not path.exists():
            return fallback
        if path.stat().st_size > 2 * 1024 * 1024:
            raise ValueError('oversized')
        result = json.loads(path.read_text(encoding='utf-8'))
        stamp = datetime.fromisoformat(result['retrieved_at_utc'])
        if stamp.tzinfo is None or not timedelta(minutes=-5) <= now-stamp <= timedelta(hours=3):
            return dict(fallback, status='stale')
        if not isinstance(result.get('items'), list):
            raise ValueError('invalid')
        return result
    except (OSError, ValueError, TypeError, KeyError):
        return dict(fallback, status='unavailable')


if __name__ == '__main__':
    result = fetch_news(os.getenv('MASSIVE_API_KEY', ''), PATH)
    print(json.dumps({'provider': result['provider'], 'status': result['status'], 'headlines': len(result['items'])}))
