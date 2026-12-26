"""Reconcile trailing cash against six independently retained SEC observations."""
from __future__ import annotations

from datetime import date, timedelta
import json
import math

_TAGS = ("NetCashProvidedByUsedInOperatingActivities", "PaymentsToAcquirePropertyPlantAndEquipment")
_LABELS = ("operating_cash", "capex")
_FLOWS = (*_LABELS, "free_cash_flow")


def _number(value):
    return type(value) in (int, float) and abs(value) <= 2**53 - 1 and math.isfinite(value)


def _day(text):
    value = date.fromisoformat(text)
    if value.isoformat() != text:
        raise ValueError("An exact SEC calendar date is required")
    return value


def _disputed(db, cik, as_of):
    # Read historical databases as they are. Only the newer SEC ingestion
    # retains alternate company-fact versions under the old lookup key.
    if db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sec_fact_versions'").fetchone():
        from .sec_fact_versions import disputed_inputs
        return disputed_inputs(db, cik, as_of)
    return set()


def _resolve(db, cik, as_of, receipts, start, end, conflicts):
    """Use the accession in the published claim. Never search for a better value."""
    if not isinstance(receipts, (list, tuple)) or len(receipts) != 2:
        return None
    first = receipts[0]
    if not isinstance(first, dict):
        return None
    accession, filed = first.get("accession"), first.get("filed")
    if not accession or not end <= _day(filed) < _day(as_of):
        return None
    begin, last = start.isoformat(), end.isoformat()
    retained = {tag: set() for tag in _TAGS}
    for tag, raw, form, day, origin in db.execute(
        "SELECT tag,value_json,form,filed_date,start_date FROM financial_facts "
        "WHERE cik=? AND taxonomy='us-gaap' AND unit='USD' AND tag IN (?,?) "
        "AND end_date=? AND accession=? AND filed_date<?",
        (cik, *_TAGS, last, accession, as_of),
    ):
        if origin != begin:
            # An independent three-month column in a nine-month filing
            # is legitimate. A competing fiscal start in the same window
            # cannot establish a comparable YTD value.
            if origin and abs((_day(origin) - start).days) <= 14:
                return None
            continue
        value = json.loads(raw)
        if (not _number(value) or day != filed or form not in ("10-Q", "10-Q/A")
                or (tag, "USD", begin, last, accession) in conflicts):
            return None
        retained[tag].add((value, form))
    if any(len(points) != 1 for points in retained.values()):
        return None
    pair = []
    for tag, receipt in zip(_TAGS, receipts):
        value, form = next(iter(retained[tag]))
        item = dict(tag=tag, start=begin, end=last, accession=accession, filed=filed, form=form,
                    cik=cik, unit="USD", currency="USD", taxonomy="us-gaap", value=value)
        if (not isinstance(receipt, dict) or any(receipt.get(k) != item[k] for k in ("tag", "filed", "accession"))
                or any(k in receipt and receipt[k] != v for k, v in item.items())
                or ("value" in receipt and not _number(receipt["value"]))):
            return None
        pair.append(item)
    if pair[0]["form"] != pair[1]["form"] or pair[1]["value"] < 0:
        return None
    return pair


def _compatible_window(base_start, base_end, prior_end, end):
    if not base_start <= prior_end < base_end < end:
        return False
    a = (prior_end - base_start).days + 1
    b = (end - base_end).days
    return (350 <= (end - prior_end).days <= 380 and abs(a - b) <= 7 and
            any(lo <= a <= hi and lo <= b <= hi for lo, hi in ((75, 105), (165, 205), (255, 285))))


def _withhold(claim, reason, invalid=()):
    return {**claim, "status": "unavailable", "reason": reason,
            **{k: None for k in _FLOWS}, **{role + "_ytd_fcf": None for role in invalid}}


# Trulieve's FY2025 statement has separate PP&E and software outlays.
# The following quarterlies use a combined caption for both columns.
# Values are reported in USD thousands, ordered current then comparable.
_TRULIEVE_PAYMENTS = {
    "2026-03-31": ("2026-05-07", "0001754195-26-000032", (55706, 13484), (51129, 20795)),
    "2026-06-30": ("2026-08-07", "0001754195-26-000069", (108847, 34495), (137224, 36808)),
    "2026-09-30": ("2026-11-05", "0001754195-26-000089", (183268, 63517), (213605, 53408)),
}


def _payment_scope(annual, bound, as_of):
    ref = _TRULIEVE_PAYMENTS.get(bound["period_end"])
    if annual["cik"] != "0001754195" or annual["period_end"] != "2025-12-31" or ref is None:
        return bound
    day, accession, current, prior = ref
    # Never reveal a disclosure on its own filing day, or let a different
    # comparative column supply a reclassified interim operating amount.
    withheld = _withhold(bound, "incompatible_cash_receipts", ("current", "prior"))
    if day >= as_of:
        return withheld
    for key, amount in zip(_LABELS, (272821000, 44193000)):
        proof = annual["evidence"][key]
        if (proof.get("accession") != "0001754195-26-000019" or proof.get("filed") != "2026-02-26"
                or annual["values"][key] != amount):
            return withheld
    for role, values in (("current", current), ("prior", prior)):
        for row, amount in zip(bound["evidence"][role], values):
            if (row["accession"] != accession or row["filed"] != day or row["form"] != "10-Q"
                    or row["value"] != amount * 1000):
                return withheld
    return {**withheld, "reason": "changed_payment_scope", "operating_cash": bound["operating_cash"],
            "payment_scope": {"annual": "property_and_equipment", "interim": "combined_capital_expenditures",
                              "filed": day, "accession": accession}}


def published_trailing(db, cik, as_of, annual, claim):
    """Check dated endpoints, source values and reconciliation before delivery."""
    if claim.get("status") != "available":
        return claim
    reject = "incompatible_cash_receipts"
    both = ("current", "prior")
    try:
        year = _day(annual["period_end"])
        end = _day(claim["period_end"])
        prior_end = _day(claim["comparable_end"])
        starts = annual["period_starts"]
        begin = _day(starts["operating_cash"])
        base = annual["values"]
        if (annual.get("cik") != cik or claim.get("cik", cik) != cik
                or claim["annual_end"] != year.isoformat() or starts["capex"] != starts["operating_cash"]
                or not _compatible_window(begin, year, prior_end, end)
                or not all(_number(base[k]) for k in _FLOWS)
                or base["operating_cash"] - base["capex"] != base["free_cash_flow"] or base["capex"] < 0):
            return _withhold(claim, reject, both)
        conflicts = _disputed(db, cik, as_of)
        evidence = claim["evidence"]
        periods = {"current": (year + timedelta(days=1), end), "prior": (begin, prior_end)}
        pairs = {role: _resolve(db, cik, as_of, evidence[role], start, last, conflicts)
                 for role, (start, last) in periods.items()}
        invalid = [role for role, pair in pairs.items() if pair is None
                   or not _number(claim[role + "_ytd_fcf"])
                   or pair[0]["value"] - pair[1]["value"] != claim[role + "_ytd_fcf"]]
        if invalid:
            return _withhold(claim, reject, invalid)
        current, prior = pairs["current"], pairs["prior"]
        if current[0]["accession"] == prior[0]["accession"] and (
                current[0]["form"] != prior[0]["form"] or current[0]["filed"] != prior[0]["filed"]):
            return _withhold(claim, reject, both)
        bound = {**claim, "evidence": pairs}
        # After the August 11 merger, CCFI is the accounting acquirer. The
        # comparative September column belongs to CCFI, not standalone Katapult.
        # Attribute the reason only when the September 10-Q was public.
        if cik == "0001785424" and year == date(2025, 12, 31) and end >= date(2026, 9, 30):
            if as_of > "2026-11-13" and current[0]["accession"] == "0001785424-26-000009" and (
                    current[0]["filed"] == "2026-11-13" and current[0]["form"] == "10-Q"):
                return _withhold(bound, "accounting_acquirer_changed")
            return _withhold(bound, reject)
        computed = {key: base[key] + current[i]["value"] - prior[i]["value"] for i, key in enumerate(_LABELS)}
        computed["free_cash_flow"] = computed["operating_cash"] - computed["capex"]
        if (computed["capex"] < 0 or not all(_number(claim[key]) and claim[key] == value
                                              for key, value in computed.items())):
            return _withhold(bound, "trailing_amount_mismatch")
        return _payment_scope(annual, bound, as_of)
    except (KeyError, ValueError, TypeError, OverflowError, IndexError):
        return _withhold(claim, reject, both)
