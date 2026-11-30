"""FRED persistence is blocked pending written permission and series-level review.

Retain source metadata and an offline synthetic normalization test path.
The legacy public callable is intentionally fail closed even with a key.
"""
from datetime import date, datetime, timezone
import math

SERIES={
 'FEDFUNDS':('Effective federal funds rate','Percent; monthly'),
 'DGS2':('2-year Treasury yield','Percent; daily'),
 'DGS10':('10-year Treasury yield','Percent; daily'),
 'T10Y2Y':('10-year minus 2-year Treasury spread','Percentage points; daily'),
 'CPIAUCSL':('Consumer price index','Index level; monthly, seasonally adjusted'),
 'UNRATE':('Unemployment rate','Percent; monthly'),
 'GDPC1':('Real GDP','Billions of chained dollars; quarterly, seasonally adjusted annual rate'),
 'BAMLH0A0HYM2':('High-yield credit spread','Percent; daily'),
}


def fred_rights_status():
    """Status only; no observation payload, no false retrieval timestamp."""
    return {
        "status": "rights_blocked",
        "reason": "fred_api_persistence_permission_unverified",
        "series": [],
        "rights_url": "https://fred.stlouisfed.org/legal/terms/",
    }


def fetch_fred(key, path, *, opener=None, now=None):
    """Legacy entry point: no request, cache read, cache write, or credential use."""
    return fred_rights_status()


def read_fred_snapshot(path=None, *, hours=36):
    """Quarantine legacy cache from report consumption without deleting artifacts."""
    return fred_rights_status()


def normalize_synthetic_series(code, observations, *, now):
    """Pure fixture transformation; not a provider fetch or publication path."""
    if code not in SERIES or not isinstance(now, datetime) or now.utcoffset() is None:
        raise ValueError("invalid synthetic fixture scope")
    values, missing = {}, set()
    for item in observations:
        stamp = date.fromisoformat(item["date"])
        if stamp > now.date():
            continue
        raw = item["value"]
        if stamp in values or stamp in missing:
            raise ValueError("duplicate synthetic observation")
        if raw == ".":
            missing.add(stamp)
            continue
        if not isinstance(raw, str):
            raise ValueError("expected numeric string")
        value = float(raw)
        if not math.isfinite(value):
            raise ValueError("nonfinite synthetic value")
        values[stamp] = value
    result = {"id": code, "observations": [
        {"date": d.isoformat(), "value": v} for d, v in sorted(values.items(), reverse=True)
    ], "missing_dates": sorted(d.isoformat() for d in missing)}
    if code == "CPIAUCSL":
        yoy = []
        for stamp, value in sorted(values.items(), reverse=True):
            try:
                prior = values.get(stamp.replace(year=stamp.year - 1))
            except ValueError:
                prior = None
            if prior is not None and prior > 0:
                change = (value / prior - 1) * 100
                if not math.isfinite(change):
                    raise ValueError("nonfinite synthetic change")
                yoy.append({"date": stamp.isoformat(), "value": change})
        result["year_over_year_observations"] = yoy
        result["year_over_year_pct"] = (
            yoy[0]["value"] if yoy and yoy[0]["date"] == result["observations"][0]["date"] else None
        )
    return result


if __name__ == "__main__":
    import json
    print(json.dumps({"provider": "FRED", "status": fred_rights_status()["status"],
                      "series_available": 0}))
