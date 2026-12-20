"""Bind published statement details to the exact retained SEC observations."""
from collections import defaultdict
from datetime import date
import json
import math
from pathlib import Path
import re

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


COMPENSATION = "ShareBasedCompensation"
_PRINCIPAL = "LongTermDebtMaturitiesRepaymentsOfPrincipal"
MATURITIES = tuple(_PRINCIPAL + part for part in (
    "InNextTwelveMonths", "InYearTwo", "InYearThree", "InYearFour", "InYearFive", "AfterYearFive"
))


def published_tables(as_of):
    """A comparative column is available only after its containing form was filed."""
    path = Path(__file__).with_name("annual_disclosures.json")
    return [record for record in json.loads(path.read_text(encoding="utf-8"))
            if _day(record["end"]) <= _day(record["filed"]) < _day(as_of)]


def annual_notes(db, cik, history, as_of):
    """Keep each retained filing edition separate, including its comparatives."""
    ends = {item["period_end"] for item in history}
    if not ends:
        return []
    tags = (COMPENSATION, *MATURITIES)
    query = (
        "SELECT tag, start_date, end_date, filed_date, accession, form, value_json "
        "FROM financial_facts WHERE cik=? AND taxonomy='us-gaap' AND unit='USD' "
        "AND form IN ('10-K','10-K/A') AND filed_date<? "
        f"AND tag IN ({','.join('?' for _ in tags)}) "
        f"AND end_date IN ({','.join('?' for _ in ends)})"
    )
    editions = defaultdict(set)
    groups = defaultdict(lambda: defaultdict(set))
    for row in db.execute(query, [cik, as_of, *tags, *ends]):
        access, filed, form = row["accession"], row["filed_date"], row["form"]
        end, start, tag = row["end_date"], row["start_date"], row["tag"]
        if not re.fullmatch(r"[0-9]{10}-[0-9]{2}-[0-9]{6}", access):
            continue
        editions[access].add((filed, form))
        values = groups[(end, filed, access, form)][tag]
        try:
            if _day(end) > _day(filed):
                continue
            if tag == COMPENSATION:
                if not 350 <= (_day(end) - _day(start)).days + 1 <= 380:
                    continue
            elif start:
                continue
            amount = _amount(row["value_json"])
            if abs(amount) > 2**53 - 1 or (tag in MATURITIES and amount < 0):
                raise ValueError("Unsupported amount")
            values.add((start, amount))
        except (ValueError, TypeError, OverflowError):
            values.add(None)
    records = []
    for (end, filed, access, form), facts in sorted(groups.items(), reverse=True):
        if len(editions[access]) != 1:
            continue
        single = {tag: next(iter(values)) for tag, values in facts.items()
                  if len(values) == 1 and None not in values}
        if not single:
            continue
        item = {"cik": cik, "end": end, "filed": filed, "accession": access,
                "form": form, "unit": "USD", "taxonomy": "us-gaap"}
        if COMPENSATION in single:
            item["start"], item["expense"] = single[COMPENSATION]
        if any(tag in single for tag in MATURITIES):
            item["principal"] = [single[tag][1] if tag in single else None for tag in MATURITIES]
        records.append(item)
    return records
