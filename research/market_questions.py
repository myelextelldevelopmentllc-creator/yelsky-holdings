"""Bounded, dated public evidence for broad-market research questions."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from math import isfinite
import re

MARKET_TERMS = ("market", "stocks", "equity", "recession", "credit", "rates",
                "inflation", "volatility", "crash", "selloff", "economy")
_STAMP = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
                    r"(?:\.[0-9]{1,6})?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])")


def _day(raw):
    if not isinstance(raw, str) or len(raw) != 10:
        return None
    try:
        value = date.fromisoformat(raw)
    except ValueError:
        return None
    return value if value.isoformat() == raw else None


def _utc(raw):
    if not isinstance(raw, str) or not _STAMP.fullmatch(raw):
        return None
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00")).astimezone(timezone.utc)
    except (OverflowError, ValueError):
        return None


def _number(value):
    # JSON booleans are integers in Python. Oversized integers cannot be
    # represented as finite browser numbers and must not break publication.
    try:
        return type(value) in (int, float) and isfinite(value)
    except OverflowError:
        return False


def _items(value):
    return value if isinstance(value, list) else []


def _status(feed):
    value = feed.get("status")
    return value if isinstance(value, str) and value else "unavailable"


def market_evidence(as_of: str, snapshot_id: str, macro: dict | None,
                    benchmarks: dict, news: dict | None) -> dict:
    cutoff = _day(as_of)
    if cutoff is None:
        raise ValueError("Use a valid YYYY-MM-DD report cutoff.")
    macro = macro if isinstance(macro, dict) else {}
    news = news if isinstance(news, dict) else {}
    macro_status, news_status = _status(macro), _status(news)
    retrieved = _utc(macro.get("retrieved_at_utc"))
    if macro_status == "available" and macro.get("retrieved_at_utc") is not None and (
            retrieved is None or retrieved.date() > cutoff):
        macro_status = "unavailable"
    observation_cutoff = retrieved.date() if retrieved is not None else cutoff
    series = []
    available = _items(macro.get("series")) if macro_status == "available" else []
    for item in available[:12]:
        if not isinstance(item, dict) or item.get("status", "available") != "available":
            continue
        code = item.get("id")
        if not isinstance(code, str) or not code.strip():
            continue
        observations = {}
        for point in _items(item.get("observations")):
            if not isinstance(point, dict):
                continue
            day, value = _day(point.get("date")), point.get("value")
            if day and day <= observation_cutoff and _number(value):
                # A conflicting copy has no authenticated ordering.
                observations[day] = value if observations.get(day, value) == value else None
        dates = sorted((day for day, value in observations.items() if value is not None), reverse=True)
        if not dates:
            continue
        window = 90 if code in ("UNRATE", "CPIAUCSL", "FEDFUNDS", "GDPC1") else 30
        earlier = next((day for day in dates if (dates[0] - day).days >= window), None)
        series.append({"id": code, "label": item.get("label"), "units": item.get("units"),
                       "status": "available", "source": item.get("source"),
                       "latest": {"date": dates[0].isoformat(), "value": observations[dates[0]]},
                       "comparison": {"date": earlier.isoformat(), "value": observations[earlier]} if earlier else None})
    prices = {}
    for ticker in ("SPY", "QQQ", "DIA", "IWM"):
        quote = benchmarks.get(ticker) if isinstance(benchmarks, dict) else None
        if not isinstance(quote, dict):
            continue
        day, close = _day(quote.get("as_of")), quote.get("close")
        if day and day <= cutoff and _number(close) and close > 0:
            prices[ticker] = {key: quote.get(key) for key in ("close", "as_of", "source")}
    headlines = []
    # Keep the original feed's publication window when a receipt is provided.
    # Earlier evidence packets only carry the individual publication times.
    received = _utc(news.get("retrieved_at_utc"))
    if news_status == "available" and news.get("retrieved_at_utc") is not None:
        if received is None:
            news_status = "unavailable"
        elif received.date() > cutoff:
            news_status = "after_cutoff"
    if news_status == "available":
        for item in _items(news.get("items")):
            if not isinstance(item, dict) or not isinstance(item.get("title"), str) or not item["title"].strip():
                continue
            stamp = _utc(item.get("published_at_utc"))
            if (stamp is None or stamp.date() > cutoff or
                    (received and not timedelta(0) <= received - stamp <= timedelta(days=14))):
                continue
            words = (item["title"] + " " + str(item.get("summary") or "")).lower()
            if not any(term in words for term in MARKET_TERMS):
                continue
            headline = {key: item.get(key) for key in ("title", "summary", "publisher", "url")}
            headline["published_at_utc"] = stamp.isoformat().replace("+00:00", "Z")
            headlines.append(headline)
            if len(headlines) == 6:
                break
    coverage = "Each covered ETF has one dated close" if prices else "No dated ETF closes are available"
    return {"version": 1, "as_of": as_of, "snapshot_id": snapshot_id,
            "macro_status": macro_status,
            "macro_retrieved_at_utc": macro.get("retrieved_at_utc") if macro_status == "available" else None,
            "series": series, "benchmarks": prices, "news_status": news_status, "headlines": headlines,
            "limits": [coverage + ", so no verified multi-day index return or drawdown is available.",
                       "Market breadth and volatility term structure are unavailable.",
                       "Historical research passages describe methods, not current market conditions."]}
