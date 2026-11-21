"""Normalize optional FMP economic and dividend calendar observations."""
import math
from datetime import date, timedelta


def number(value):
    if isinstance(value, bool) or value is None:
        return None
    try:
        result = float(value)
        return result if math.isfinite(result) else None
    except (ValueError, TypeError):
        return None


def normalize_calendar(endpoint, items, now, key):
    rows = []
    seen = set()
    def text(value, limit):
        value = str(value or "")
        return (value.replace(key, "[redacted]") if key else value)[:limit]
    for item in items[:5000]:
        if not isinstance(item, dict):
            continue
        try:
            day = date.fromisoformat(str(item['date'])[:10])
        except (KeyError, ValueError, TypeError):
            continue
        if not now.date() - timedelta(days=7) <= day <= now.date() + timedelta(days=30):
            continue
        if endpoint == 'economic-calendar':
            event = item.get('event')
            if not isinstance(event, str) or not event.strip():
                continue
            row = {'date': day.isoformat(), 'event': text(event, 300),
                   'country': text(item.get('country'), 20),
                   'currency': text(item.get('currency'), 10),
                   'previous': number(item.get('previous')), 'estimate': number(item.get('estimate')),
                   'actual': number(item.get('actual')) if day < now.date() else None}
            identity = (row['date'], row['event'], row['country'])
        else:
            symbol = item.get('symbol')
            if not isinstance(symbol, str) or not symbol or len(symbol) > 19 or not all(c.isalnum() or c in '.-' for c in symbol):
                continue
            row = {'date': day.isoformat(), 'symbol': symbol,
                   'dividend': number(item.get('dividend')), 'adjusted_dividend': number(item.get('adjDividend')),
                   'currency': text(item.get('currency'), 10)}
            for field in ('recordDate', 'paymentDate', 'declarationDate'):
                try: row[field] = date.fromisoformat(str(item.get(field))).isoformat()
                except (ValueError, TypeError): row[field] = None
            identity = (row['date'], symbol)
        if identity not in seen:
            rows.append(row)
            seen.add(identity)
    return sorted(rows, key=lambda row: row['date'])[:1000]
