"""Optional Finnhub general-market headlines; no webhook or client-side credentials."""
from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from .news_media import image_url,summary

SOURCE = 'Finnhub market news'


def fetch_news(key: str, output: Path, *, opener=urlopen, now=None) -> dict:
    now = now or datetime.now(timezone.utc)
    result = {'provider': SOURCE, 'retrieved_at_utc': now.isoformat(),
              'cadence': 'hourly snapshot', 'status': 'unconfigured', 'items': []}
    if key:
        request = Request('https://finnhub.io/api/v1/news?category=general',
                          headers={'X-Finnhub-Token': key, 'Accept': 'application/json'})
        try:
            with opener(request, timeout=30) as response:
                raw = response.read(2 * 1024 * 1024 + 1)
            if len(raw) > 2 * 1024 * 1024:
                raise ValueError('oversized')
            payload = json.loads(raw)
            if not isinstance(payload, list):
                raise ValueError('invalid')
            seen = set()
            for item in payload[:200]:
                if not isinstance(item, dict):
                    continue
                try:
                    url = item.get('url', '')
                    parsed = urlparse(url) if isinstance(url, str) else None
                    title = item.get('headline')
                    if (not parsed or parsed.scheme != 'https' or not parsed.hostname
                            or parsed.username or parsed.password or key in url or url in seen
                            or not isinstance(title, str) or not title.strip()):
                        continue
                    seconds = item.get('datetime')
                    if not isinstance(seconds, (int, float)) or isinstance(seconds, bool):
                        continue
                    stamp = datetime.fromtimestamp(seconds, timezone.utc)
                    if stamp > now + timedelta(minutes=5) or stamp < now - timedelta(days=14):
                        continue
                    related = item.get('related', '')
                    tags = related.split(',') if isinstance(related, str) else []
                    result['items'].append({
                        'title': title.replace(key, '[redacted]')[:500], 'url': url,
                        'publisher': str(item.get('source') or 'Publisher not supplied').replace(key, '[redacted]')[:120],
                        'published_at_utc': stamp.isoformat(),
                        'tickers': [t.strip() for t in tags if re.fullmatch(r'[A-Z0-9][A-Z0-9.\-]{0,15}', t.strip())][:20],
                        'provider': SOURCE, 'image_url': image_url(item.get('image'),key),
                        'summary': summary(item.get('summary'),key),
                    })
                    seen.add(url)
                except (ValueError, OverflowError, OSError):
                    continue
            result['items'].sort(key=lambda item: item['published_at_utc'], reverse=True)
            result['items'] = result['items'][:100]
            result['status'] = 'available' if result['items'] else 'empty'
        except HTTPError as error:
            result['status'] = ('access_denied' if error.code in (401, 403)
                                else 'rate_limited' if error.code == 429 else 'unavailable')
        except (OSError, URLError, ValueError, TimeoutError):
            result['status'] = 'unavailable'
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix('.tmp')
    temporary.write_text(json.dumps(result, ensure_ascii=True, separators=(',', ':')), encoding='utf-8')
    temporary.replace(output)
    return result
