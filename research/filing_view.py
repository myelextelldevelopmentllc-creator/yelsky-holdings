"""Point-in-time, in-site index of facts from the latest available 10-Q.

This is a sourced XBRL extract, not a substitute for the complete filing text.
"""
import json
import math
from datetime import date, timedelta

from .metrics import TAGS, ANNUAL


def _comparative_flows(candidates, selected, filing, cik):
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
    comparisons = []
    for (key, basis, _tag), (current, previous) in sorted(groups.items()):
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
    facts = db.execute(
        "SELECT taxonomy,tag,unit,start_date,end_date,value_json,filed_date,accession,form "
        "FROM financial_facts WHERE cik=? AND accession=? AND filed_date<=? "
        "AND (taxonomy='us-gaap' OR taxonomy='dei')", (cik, accession, cutoff),
    ).fetchall()
    report_date = filing['report_date']
    selected = {}
    candidates = []
    for row in facts:
        try:
            value = json.loads(row['value_json'])
            if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value):
                continue
            end = date.fromisoformat(row['end_date'])
            if end > date.fromisoformat(filing['filing_date']):
                continue
            days = (end - date.fromisoformat(row['start_date'])).days if row['start_date'] else None
        except (ValueError, TypeError, OverflowError):
            continue
        if row['tag'] == 'EntityCommonStockSharesOutstanding' and row['taxonomy'] == 'dei' and row['unit'] == 'shares' and days is None:
            key = 'shares_outstanding'
            basis = 'point_in_time'
        elif row['tag'] in ('WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfSharesOutstandingBasic') and row['unit'] == 'shares' and days is not None:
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
        # Prefer the canonical tag listed first and the period nearest the filing report date.
        priority = TAGS.get(key, (row['tag'],)).index(row['tag']) if key in TAGS else 0
        rank = (-priority, row['end_date'], row['start_date'])
        if group not in selected or rank > selected[group][0]:
            selected[group] = (rank, item)
    url = None
    if accession and len(accession) == 20 and accession[10] == '-' and accession[13] == '-' and accession.replace('-', '').isdigit():
        url = f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/{accession}-index.html"
    return {'status': 'available', 'form': filing['form'], 'accession': accession,
            'filed': filing['filing_date'], 'period_end': report_date,
            'source_url': url, 'primary_document': filing['primary_document'],
            'facts': [value[1] for _, value in sorted(selected.items())],
            'cik': cik,
            'comparative_facts': _comparative_flows(candidates, selected, filing, cik),
            'scope': 'Selected standardized XBRL facts; issuer-specific notes, MD&A, risk factors and complete filing text are not included.'}
