"""Optional market news snapshots and explicitly cleared article text."""
from __future__ import annotations
import json
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from urllib.request import Request, urlopen
from .news_media import image_url,summary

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
                                        'image_url': image_url(item.get('image_url'),key),
                                        'summary': summary(item.get('description'),key),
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


def merge_news(feeds: list[dict], *, now=None) -> dict:
    """Merge fresh provider snapshots, preferring Massive for duplicate URLs."""
    now = now or datetime.now(timezone.utc)
    providers = [{'provider': feed['provider'], 'status': feed['status']} for feed in feeds]
    items = {}
    for feed in feeds:
        if feed.get('status') != 'available':
            continue
        for item in feed.get('items', []):
            url = item['url'].split('#', 1)[0]
            if url in items:
                if not items[url].get('image_url') and item.get('image_url'):items[url]['image_url']=item['image_url']
                items[url]['tickers'] = sorted(set(items[url]['tickers'] + item.get('tickers', [])))[:20]
            else:
                items[url] = dict(item, provider=feed['provider'], url=url)
    statuses = {feed['status'] for feed in feeds}
    status = ('available' if items else 'unconfigured' if statuses == {'unconfigured'}
              else 'empty' if 'empty' in statuses else 'unavailable')
    return {'provider': 'Market news', 'retrieved_at_utc': now.isoformat(),
            'cadence': 'hourly snapshot', 'status': status, 'providers': providers,
            'items': sorted(items.values(), key=lambda item: item['published_at_utc'], reverse=True)[:100]}


def fetch_all_news(massive_key: str, finnhub_key: str, directory: Path, *,
                   massive_opener=urlopen, finnhub_opener=urlopen, now=None) -> dict:
    from .finnhub import fetch_news as fetch_finnhub
    now = now or datetime.now(timezone.utc)
    feeds = [fetch_news(massive_key, directory / 'massive-news.json', opener=massive_opener, now=now),
             fetch_finnhub(finnhub_key, directory / 'finnhub-news.json', opener=finnhub_opener, now=now)]
    # Remove either credential if a provider accidentally echoes it in public text.
    for feed in feeds:
        clean = []
        for item in feed['items']:
            if any(key and key in item['url'] for key in (massive_key, finnhub_key)):
                continue
            item['image_url']=image_url(item.get('image_url'),massive_key,finnhub_key)
            for field in ('title', 'publisher', 'summary'):
                if not isinstance(item.get(field),str):item[field]=''
                for key in (massive_key, finnhub_key):
                    if key:
                        item[field] = item[field].replace(key, '[redacted]')
            clean.append(item)
        feed['items'] = clean
        if feed['status'] == 'available' and not clean:
            feed['status'] = 'empty'
    result = merge_news(feeds, now=now)
    path = directory / 'news.json'
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(result, ensure_ascii=True, separators=(',', ':')), encoding='utf-8')
    temporary.replace(path)
    return result


def attach_authorized_articles(news: dict, path: Path, *, now=None) -> dict:
    """Attach operator-cleared plaintext by exact article URL from a separate manifest."""
    now = now or datetime.now(timezone.utc)
    try:
        if path.stat().st_size > 2 * 1024 * 1024:
            return news
        records = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return news
    if not isinstance(records, dict):
        return news

    items = []
    for item in news["items"]:
        if not isinstance(item, dict) or not isinstance(item.get("url"), str):
            continue
        approved = records.get(item["url"])
        if isinstance(approved, dict):
            text = approved.get("text")
            credit = approved.get("credit")
            expires = approved.get("display_until_utc")
            try:
                expiry = datetime.fromisoformat(expires)
                active = expiry.tzinfo is not None and now < expiry
            except (TypeError, ValueError):
                active = False
            if (approved.get("public_display_authorized") is True and active
                    and isinstance(text, str) and 0 < len(text.strip()) <= 60000
                    and isinstance(credit, str) and 0 < len(credit.strip()) <= 300):
                item = dict(item, authorized_article={
                    "text": text.strip(), "credit": credit.strip(),
                    "display_until_utc": expiry.astimezone(timezone.utc).isoformat(),
                })
        items.append(item)
    return dict(news, items=items)


if __name__ == '__main__':
    result = fetch_all_news(os.getenv('MASSIVE_API_KEY', ''), os.getenv('FINNHUB_API_KEY', ''), PATH.parent)
    print(json.dumps({'provider': result['provider'], 'status': result['status'],
                      'providers': result['providers'], 'headlines': len(result['items'])}))
