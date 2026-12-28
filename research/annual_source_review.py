"""Bind selected SEC annual lines to the exact retained Companyfacts observations.

Only public annual presentation is changed. No database writes, hidden network
requests, guessed form types or assumptions about who submitted an accession.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timezone
import json
import math
import re

from .metrics import ANNUAL, TAGS


def _day(text: str) -> date:
    day = date.fromisoformat(text)
    if day.isoformat() != text:
        raise ValueError("Expected an ISO calendar date")
    return day


def _source_member(cik, key):
    """Only allow identified public SEC feeds. Never send paths or arbitrary metadata."""
    digest, url, retrieved = key
    name = "CIK" + cik + ".json"
    if not isinstance(digest, str) or not re.fullmatch("[0-9a-f]{64}", digest):
        return None
    bulk = "https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip#" + name
    direct = "https://data.sec.gov/api/xbrl/companyfacts/" + name
    if url not in (bulk, direct):
        return None
    try:
        stamp = datetime.fromisoformat(retrieved)
        if stamp.tzinfo is None or not isinstance(retrieved, str) or "T" not in retrieved:
            return None
        stamp = stamp.astimezone(timezone.utc).isoformat()
    except (TypeError, ValueError, OverflowError):
        return None
    # For ZIP members this is the extraction time recorded by the importer.
    # It cannot establish when the filing was public or known to any user.
    return {"member_sha256": digest, "url": url, "recorded_at_utc": stamp,
            "event": "member_extracted" if url == bulk else "response_retrieved"}


def _observations(db, cik, as_of, periods):
    selected = {(r["tag"], p["period_end"], r["accession"])
                for p in periods for r in p["evidence"].values()}
    facts = defaultdict(set)
    origins = defaultdict(set)
    if not selected:
        return facts, origins
    ends = sorted({x[1] for x in selected})
    tags = sorted({x[0] for x in selected})
    query = (
        "SELECT f.tag,f.end_date,f.accession,f.start_date,f.filed_date,f.form,f.value_json,"
        "s.sha256,s.url,s.retrieved_at FROM financial_facts f "
        "LEFT JOIN sources s ON f.source_sha256=s.sha256 "
        "WHERE f.cik=? AND f.taxonomy='us-gaap' AND f.unit='USD' "
        "AND f.filed_date<? "
        f"AND f.tag IN ({','.join('?' for _ in tags)}) "
        f"AND f.end_date IN ({','.join('?' for _ in ends)})"
    )
    from .sec_fact_versions import disputed_inputs
    conflicts = disputed_inputs(db, cik, as_of)
    duration = {tag for field in ANNUAL for tag in TAGS[field]}
    selected_days = {(r["tag"], p["period_end"]): (r["filed"], r["accession"])
                     for p in periods for r in p["evidence"].values()}
    disputed_amendments = set()
    for tag, end, accession, start, filed, form, raw, digest, url, stamp in db.execute(
        query, [cik, as_of, *tags, *ends]
    ):
        key = (tag, end, accession)
        retained = selected_days.get((tag, end))
        if retained is None or (key not in selected and form != "10-K/A"):
            continue
        try:
            last = _day(end)
            if last > _day(filed):
                raise ValueError("Period after filing")
            if tag in duration:
                if not start or not 330 <= (last - _day(start)).days <= 380:
                    continue  # A quarter or YTD for the same end is a different duration.
            elif start:
                continue
            # Another frame can contradict the form even if the importer
            # stored it under a distinct key. It may disprove an annual
            # receipt, but can never supply one.
            if form not in ("10-K", "10-K/A"):
                facts[key].add(None)
                continue
            if key not in selected:
                # A nonnumeric projection of a conflicting later amendment
                # must not silently restore the superseded earlier value.
                if form == "10-K/A" and filed >= retained[0] and (
                        (tag, "USD", start, end, accession) in conflicts or raw == "null"):
                    disputed_amendments.add((tag, end, retained[1]))
                continue
            if (tag, "USD", start, end, accession) in conflicts:
                facts[key].add(None)
            amount = json.loads(raw)
            if type(amount) not in (float, int) or not math.isfinite(amount):
                raise ValueError("Unusable annual amount")
            facts[key].add((start or None, filed, form, amount))
            origins[key].add((digest, url, stamp))
        except (TypeError, ValueError, OverflowError):
            facts[key].add(None)
    for key in disputed_amendments:
        facts[key].add(None)
    return facts, origins


def bind_annual_observations(db, cik, as_of, periods):
    """Keep independent lines available when another observation is disputed."""
    if not periods:
        return []
    _day(as_of)
    if not isinstance(cik, str) or not re.fullmatch("[0-9]{10}", cik) or not int(cik):
        raise ValueError("Expected a 10-digit SEC issuer identifier")
    facts, origins = _observations(db, cik, as_of, periods)
    result = []
    for period in periods:
        values = dict(period["values"])
        starts = dict(period["period_starts"])
        end = period["period_end"]
        evidence, held, members = {}, {}, defaultdict(list)
        for label, proof in period["evidence"].items():
            key = (proof["tag"], end, proof["accession"])
            candidates = facts[key]
            match = next(iter(candidates)) if len(candidates) == 1 else None
            if (match is None or proof["tag"] not in TAGS.get(label, ())
                    or match[1] != proof["filed"] or match[0] != starts.get(label)
                    or type(values.get(label)) not in (int, float) or values[label] != match[3]):
                values.pop(label, None)
                starts.pop(label, None)
                held[label] = "conflicting_annual_observations" if len(candidates) > 1 else "unproved_annual_observation"
                continue
            start, filed, form, amount = match
            evidence[label] = {**proof, "cik": cik, "end": end, "taxonomy": "us-gaap",
                               "unit": "USD", "currency": "USD", "form": form, "value": amount}
            if start is not None:
                evidence[label]["start"] = start
            if len(origins[key]) == 1:
                members[next(iter(origins[key]))].append(label)
        if "operating_cash" in held or "capex" in held:
            values.pop("free_cash_flow", None)
        item = {**period, "cik": cik, "values": values, "evidence": evidence, "period_starts": starts}
        if held:
            item["annual_exclusions"] = held
        receipts = []
        for source, labels in members.items():
            record = _source_member(cik, source)
            if record:
                # A processing record preceding a member's filing cannot
                # establish ingestion of that fact. Omit only its attribution.
                covered = sorted(k for k in labels
                                 if evidence[k]["filed"] <= record["recorded_at_utc"][:10])
                if covered:
                    receipts.append({**record, "fields": covered})
        if receipts:
            item["annual_sources"] = sorted(receipts, key=lambda row: row["member_sha256"])
        result.append(item)
    return result
