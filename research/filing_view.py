"""Point-in-time, in-site index of facts from the latest available 10-Q.

This is a sourced XBRL extract, not a substitute for the complete filing text.
"""
import json
import math
import re
from datetime import date, timedelta

from .metrics import TAGS, ANNUAL
from .sec_fact_versions import disputed_inputs


def _comparative_flows(candidates, selected, filing, cik, excluded):
    """Keep a prior-year comparison only when this same 10-Q supplies both legs.

    The current-period fact index stays independent. A different version, tag,
    duration or ambiguous frame must not silently supply a prior amount.
    """
    try:
        report_end = date.fromisoformat(filing["report_date"])
    except (TypeError, ValueError):
        return []
    groups = {}
    for fact, form in candidates:
        key = (fact["key"], fact["basis"], fact["tag"])
        end = date.fromisoformat(fact["end"])
        lag = (report_end - end).days
        if lag != 0 and not 350 <= lag <= 380:
            continue
        current, previous = groups.setdefault(key, ({}, {}))
        group = previous if lag else current
        # Equivalent repeated frames are harmless. Conflicting records are not.
        identity = (fact["start"], fact["end"], fact["value"], form, fact["filed"])
        group[identity] = (fact, form)
    # A segment and the issuer total can both have a valid revenue QName.
    # A matching tag on one leg does not resolve a disagreement on the other.
    conflicts = set()
    for basis in ("three_months", "year_to_date"):
        alternatives = [group for (key, span, _), (_, group) in groups.items()
                        if key == "revenue" and span == basis and group]
        if (("revenue", basis) in selected and len(alternatives) > 1
                and len({point for group in alternatives for point in group}) > 1):
            conflicts.add(("revenue", basis))
            excluded.append({"key": "revenue", "basis": basis, "reason": "conflicting_prior_revenue"})
    comparisons = []
    for (key, basis, _tag), (current, previous) in sorted(groups.items()):
        if (key, basis) in conflicts:
            continue
        if len(current) != 1 or len(previous) != 1:
            continue
        here, here_form = next(iter(current.values()))
        prior, prior_form = next(iter(previous.values()))
        if (here_form != filing["form"] or prior_form != filing["form"]
                or here["filed"] != filing["filing_date"] or prior["filed"] != here["filed"]
                or selected.get((key, basis), (None, None))[1] != here):
            continue
        start = date.fromisoformat(here["start"])
        prior_start = date.fromisoformat(prior["start"])
        prior_end = date.fromisoformat(prior["end"])
        span = (report_end - start).days + 1
        prior_span = (prior_end - prior_start).days + 1
        if (not 350 <= (start - prior_start).days <= 380 or abs(span - prior_span) > 7
                or not any(lo <= span <= hi and lo <= prior_span <= hi
                           for lo, hi in ((75, 105), (165, 205), (255, 285)))):
            continue
        comparisons.append(dict(prior, cik=cik, form=filing["form"], taxonomy="us-gaap"))
    return comparisons


def _filing_day(value):
    try:
        day = date.fromisoformat(value)
    except (ValueError, TypeError):
        return None
    return day if day.isoformat() == value else None


def _standard_duration(basis, length):
    if basis == "three_months":
        return 75 <= length <= 105
    return 165 <= length <= 205 or 255 <= length <= 285


def _disputed_periods(db, cik, accession, as_of, report_end, facts):
    """A held key cannot be replaced with a different frame, start or tag."""
    current, prior = set(), set()
    conflicts = disputed_inputs(db, cik, as_of)
    frames = {}
    for row in facts:
        if row["taxonomy"] != "us-gaap":
            continue
        signature = (row["form"], row["filed_date"])
        key = (row["tag"], row["unit"], row["start_date"], row["end_date"], accession)
        if frames.setdefault(key, signature) != signature:
            conflicts.add(key)
    if db.execute("SELECT 1 FROM share_fact_conflicts WHERE cik=? AND accession=? "
                  "AND observation_date>=? AND filed_date<? LIMIT 1",
                  (cik, accession, report_end.isoformat(), as_of)).fetchone():
        current.add(("shares_outstanding", "point_in_time"))
    for tag, unit, first, last, version in conflicts:
        if version != accession:
            continue
        start, end = _filing_day(first), _filing_day(last)
        if not end or (first and not start):
            continue
        days = (end - start).days if start else None
        if days is None:
            basis = "point_in_time"
        elif 65 <= days <= 105:
            basis = "three_months"
        elif 106 <= days <= 310:
            basis = "year_to_date"
        else:
            continue
        if unit == "USD":
            key = next((k for k, tags in TAGS.items() if tag in tags), None)
            if not key or (key in ANNUAL) != bool(start):
                continue
        elif unit == "shares" and start and tag in (
            "WeightedAverageNumberOfDilutedSharesOutstanding", "WeightedAverageNumberOfSharesOutstandingBasic"
        ):
            key = "diluted_weighted_average_shares" if "Diluted" in tag else "basic_weighted_average_shares"
        else:
            continue
        if end == report_end:
            current.add((key, basis))
        elif start and 350 <= (report_end - end).days <= 380:
            prior.add((key, basis))
    return current, prior


def latest_quarterly_filing(db, cik: str, as_of: str) -> dict:
    cutoff = (date.fromisoformat(as_of) - timedelta(days=1)).isoformat()
    filing = db.execute(
        "SELECT accession,form,filing_date,report_date,primary_document "
        "FROM filings WHERE cik=? AND form IN ('10-Q','10-Q/A') AND filing_date<=? "
        "ORDER BY filing_date DESC,accession DESC LIMIT 1", (cik, cutoff),
    ).fetchone()
    if not filing:
        return {'status': 'unavailable', 'reason': 'No eligible 10-Q in the SEC submissions archive'}
    accession = filing['accession']
    filed, report_end = _filing_day(filing["filing_date"]), _filing_day(filing["report_date"])
    if (not filed or not report_end or report_end > filed or not re.fullmatch(r"[0-9]{1,10}", str(cik))
            or int(cik) <= 0 or not re.fullmatch(r"[0-9]{10}-[0-9]{2}-[0-9]{6}", accession)
            or not int(accession[:10]) or not int(accession[-6:])):
        return {"status": "unavailable", "reason": "Invalid SEC quarterly filing identity or period"}
    facts = db.execute(
        "SELECT taxonomy,tag,unit,start_date,end_date,value_json,filed_date,accession,form "
        "FROM financial_facts WHERE cik=? AND accession=? AND filed_date<=? "
        "AND (taxonomy='us-gaap' OR taxonomy='dei')", (cik, accession, cutoff),
    ).fetchall()
    report_date = filing['report_date']
    groups, post_report = {}, set()
    candidates = []
    for row in facts:
        if row['filed_date'] != filing['filing_date'] or row['form'] != filing['form']:
            continue
        try:
            value = json.loads(row['value_json'])
            if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value):
                continue
            end = _filing_day(row['end_date'])
            start = _filing_day(row['start_date'])
            if not end or end > filed or (row['start_date'] and (not start or start > end)):
                continue
            days = (end - start).days if start else None
        except (ValueError, TypeError, OverflowError):
            continue
        if row['unit'] == 'shares' and (not 0 < value < 2**53 or int(value) != value):
            continue
        if row['tag'] == 'EntityCommonStockSharesOutstanding' and end >= report_end and row['taxonomy'] == 'dei' and row['unit'] == 'shares' and days is None:
            key = 'shares_outstanding'
            basis = 'point_in_time'
        elif row['taxonomy'] == 'us-gaap' and row['tag'] in ('WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfSharesOutstandingBasic') and row['unit'] == 'shares' and days is not None:
            key = 'diluted_weighted_average_shares' if 'Diluted' in row['tag'] else 'basic_weighted_average_shares'
            basis = 'three_months' if 65 <= days <= 105 else 'year_to_date' if 106 <= days <= 310 else None
        elif row['taxonomy'] == 'us-gaap' and row['unit'] == 'USD':
            key = next((name for name, priorities in TAGS.items() if row['tag'] in priorities), None)
            basis = ('three_months' if 65 <= days <= 105 else 'year_to_date' if 106 <= days <= 310 else None) if days is not None else 'point_in_time'
            if key in ANNUAL and basis == 'point_in_time':
                basis = None
            if key not in ANNUAL and basis != 'point_in_time':
                basis = None
        else:
            continue
        if not key or not basis:
            continue
        item = {'key': key, 'basis': basis, 'value': float(value), 'unit': row['unit'],
                'tag': row['tag'], 'start': row['start_date'] or None, 'end': row['end_date'],
                'filed': row['filed_date'], 'accession': accession}
        if key in ANNUAL and basis != "point_in_time":
            candidates.append((item, row["form"]))
        if report_date and basis != "point_in_time" and row["end_date"] != report_date:
            continue
        group = (key, basis)
        # A later balance from a dated event or note is not the period close.
        # The DEI cover observation has its own explicitly dated exception.
        if basis == "point_in_time" and key != "shares_outstanding" and end > report_end:
            post_report.add(group)
            continue
        # Prefer the exact reporting date over an earlier comparative balance,
        # then the canonical concept. Frame order is not evidence of priority.
        priority = TAGS.get(key, (row['tag'],)).index(row['tag']) if key in TAGS else 0
        rank = (end, -priority)
        choices = groups.setdefault(group, {}).setdefault(rank, {})
        choices[(start, value)] = item

    selected, other = {}, []
    excluded = [{"key": key, "basis": basis, "reason": "after_report_date"}
                for key, basis in sorted(post_report)]
    current_holds, prior_holds = _disputed_periods(db, cik, accession, as_of, report_end, facts)
    for holds, reason in ((current_holds, "conflicting_observations"),
                          (prior_holds, "conflicting_prior_observations")):
        excluded.extend({"key": key, "basis": basis, "reason": reason} for key, basis in sorted(holds))
    for group, choices in sorted(groups.items()):
        if group in current_holds:
            continue
        rank = max(choices)
        best = choices[rank]
        key, basis = group
        if key == "revenue" and len(choices) > 1:
            # Distinct tags can represent one division and the entire issuer
            # in the same submission. Do not substitute a preferred tag,
            # an older comparative, or a larger amount for a scope decision.
            if len({point for source in choices.values() for point in source}) > 1:
                excluded.append({"key": key, "basis": basis, "reason": "conflicting_revenue_concepts"})
                continue
        if len(best) != 1:
            excluded.append({"key": key, "basis": basis, "reason": "conflicting_observations"})
            continue
        (start, _), item = next(iter(best.items()))
        if (basis == "point_in_time" and key != "shares_outstanding" and rank[0] != report_end
                or start and not _standard_duration(basis, (report_end - start).days + 1)):
            other.append(item)
            continue
        selected[group] = (rank, item)

    comparisons = _comparative_flows(candidates, selected, filing, cik, excluded)
    comparative = [r for r in comparisons if (r["key"], r["basis"]) not in prior_holds]
    url = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/{accession}-index.html"
    return {'status': 'available', 'form': filing['form'], 'accession': accession,
            'filed': filing['filing_date'], 'period_end': report_date,
            'source_url': url, 'primary_document': filing['primary_document'],
            'facts': [value[1] for _, value in sorted(selected.items())],
            'cik': cik, 'other_observations': other, 'excluded_facts': excluded,
            'comparative_facts': comparative,
            'scope': 'Selected standardized XBRL facts; issuer-specific notes, MD&A, risk factors and complete filing text are not included.'}
