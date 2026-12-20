"""Bind published statement details to the exact retained SEC observations."""
from collections import defaultdict
from datetime import date
import json
import math

from .metrics import ANNUAL


def _day(value):
    day = date.fromisoformat(value)
    if day.isoformat() != value:
        raise ValueError("Expected a calendar date")
    return day


def _amount(value_json):
    value = json.loads(value_json)
    if type(value) not in (int, float) or not math.isfinite(value):
        raise ValueError("Expected a finite amount")
    return value


def with_period_starts(db, cik, history, as_of):
    """Preserve the original evidence and omit starts that cannot be proved."""
    if not history:
        return history
    ends = {item["period_end"] for item in history}
    query = (
        "SELECT tag, start_date, end_date, filed_date, accession, form, value_json "
        "FROM financial_facts WHERE cik=? AND taxonomy='us-gaap' AND unit='USD' "
        "AND form IN ('10-K','10-K/A') AND filed_date<? AND start_date<>'' "
        f"AND end_date IN ({','.join('?' for _ in ends)})"
    )
    candidates = defaultdict(set)
    for row in db.execute(query, [cik, as_of, *ends]):
        key = (row["end_date"], row["tag"], row["accession"], row["filed_date"])
        try:
            start, end = _day(row["start_date"]), _day(row["end_date"])
            if end > _day(row["filed_date"]) or not 330 <= (end - start).days <= 380:
                continue
            candidates[key].add((start, row["form"], _amount(row["value_json"])))
        except (ValueError, TypeError, OverflowError):
            candidates[key].add(None)
    output = []
    for item in history:
        starts = {}
        end = item["period_end"]
        for metric, proof in item["evidence"].items():
            if metric not in ANNUAL:
                continue
            matches = candidates.get((end, proof["tag"], proof["accession"], proof["filed"]), set())
            if len(matches) != 1 or None in matches:
                continue
            start, _, value = next(iter(matches))
            # Keep all dates admitted by annual_metrics. The UI separately
            # decides whether a duration supports like-for-like comparisons.
            if value == item["values"].get(metric):
                starts[metric] = start.isoformat()
        output.append({**item, "period_starts": starts})
    return output
