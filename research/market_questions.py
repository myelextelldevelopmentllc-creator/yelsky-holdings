"""Bounded, dated public evidence for broad-market research questions."""
from __future__ import annotations

from datetime import date, timedelta
from math import isfinite

MARKET_TERMS = ("market", "stocks", "equity", "recession", "credit", "rates",
                "inflation", "volatility", "crash", "selloff", "economy")


def market_evidence(as_of: str, snapshot_id: str, macro: dict | None,
                    benchmarks: dict, news: dict | None) -> dict:
    cutoff = date.fromisoformat(as_of)
    series = []
    for item in ((macro or {}).get("series") or [])[:12]:
        if not isinstance(item, dict):
            continue
        observations = []
        for point in (item.get("observations") or []):
            if not isinstance(point, dict):
                continue
            try:
                stamp = date.fromisoformat(point["date"])
                value = point["value"]
                if stamp <= cutoff and isinstance(value, (int, float)) and isfinite(value):
                    observations.append({"date": stamp.isoformat(), "value": value})
            except (KeyError, TypeError, ValueError):
                continue
        if not observations:
            continue
        observations.sort(key=lambda point: point["date"], reverse=True)
        latest = observations[0]
        window = 90 if item.get("id") in ("UNRATE", "CPIAUCSL", "FEDFUNDS", "GDPC1") else 30
        comparison_date = (date.fromisoformat(latest["date"]) - timedelta(days=window)).isoformat()
        comparison = next((point for point in observations if point["date"] <= comparison_date), None)
        series.append({"id": item.get("id"), "label": item.get("label"),
                       "units": item.get("units"), "status": item.get("status"),
                       "source": item.get("source"), "latest": latest,
                       "comparison": comparison})
    prices = {}
    for ticker in ("SPY", "QQQ", "DIA", "IWM"):
        quote = benchmarks.get(ticker) if isinstance(benchmarks, dict) else None
        if (isinstance(quote, dict) and isinstance(quote.get("close"), (int, float))
                and isfinite(quote["close"]) and quote["close"] > 0
                and isinstance(quote.get("as_of"), str) and quote["as_of"] <= as_of):
            prices[ticker] = {key: quote.get(key) for key in ("close", "as_of", "source")}
    headlines = []
    if (news or {}).get("status") == "available":
        for item in ((news or {}).get("items") or []):
            if not isinstance(item, dict):
                continue
            words = (str(item.get("title") or "") + " " + str(item.get("summary") or "")).lower()
            if not any(term in words for term in MARKET_TERMS):
                continue
            headlines.append({key: item.get(key) for key in
                              ("title", "summary", "published_at_utc", "publisher", "url")})
            if len(headlines) == 6:
                break
    return {"version": 1, "as_of": as_of, "snapshot_id": snapshot_id,
            "macro_status": (macro or {}).get("status", "unavailable"),
            "macro_retrieved_at_utc": (macro or {}).get("retrieved_at_utc"),
            "series": series, "benchmarks": prices,
            "news_status": (news or {}).get("status", "unavailable"), "headlines": headlines,
            "limits": ["Only one dated close per broad-market ETF is in this snapshot; no verified multi-day index return or drawdown is available.",
                       "Market breadth and volatility term structure are unavailable.",
                       "Historical research passages describe methods, not current market conditions."]}
