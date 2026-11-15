"""Conservative, inspectable annual US-GAAP metrics from filed SEC observations."""
from __future__ import annotations

import json
import math
from datetime import date, timedelta

TAGS = {
    "revenue": ("RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet"),
    "operating_income": ("OperatingIncomeLoss",),
    "net_income": ("NetIncomeLoss",),
    "operating_cash": ("NetCashProvidedByUsedInOperatingActivities",),
    "capex": ("PaymentsToAcquirePropertyPlantAndEquipment",),
    "assets": ("Assets",),
    "liabilities": ("Liabilities",),
}
ANNUAL = {"revenue", "operating_income", "net_income", "operating_cash", "capex"}


def annual_metrics(db, cik: str, as_of: str) -> dict:
    """Latest annual period and prior comparable period known before decision date.

    Conservatively make a filing available the calendar day after its filed date.
    This is not an intraday or trading-session simulation.
    """
    cutoff = date.fromisoformat(as_of) - timedelta(days=1)
    tags = [tag for choices in TAGS.values() for tag in choices]
    placeholders = ",".join("?" for _ in tags)
    facts = db.execute(
        "SELECT tag,start_date,end_date,value_json,filed_date,accession,form "
        f"FROM financial_facts WHERE cik=? AND taxonomy='us-gaap' AND unit='USD' "
        f"AND tag IN ({placeholders}) AND filed_date<=? AND form IN ('10-K','10-K/A')",
        [cik, *tags, cutoff.isoformat()],
    ).fetchall()
    values: dict[str, dict[str, tuple[tuple, float, dict]]] = {key: {} for key in TAGS}
    for row in facts:
        try:
            end = date.fromisoformat(row["end_date"])
            filed = date.fromisoformat(row["filed_date"])
            if end > filed or filed > cutoff:
                continue
            value = json.loads(row["value_json"])
            if not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value):
                continue
        except (ValueError, TypeError):
            continue
        for key, priorities in TAGS.items():
            if row["tag"] not in priorities:
                continue
            if key in ANNUAL:
                if not row["start_date"]:
                    continue
                try:
                    days = (end - date.fromisoformat(row["start_date"])).days
                except ValueError:
                    continue
                if not 330 <= days <= 380:
                    continue
            elif row["start_date"]:
                continue
            # Most recently filed observation of the preferred tag wins for one end date.
            rank = (-priorities.index(row["tag"]), filed.isoformat(), row["accession"])
            proof = {"tag": row["tag"], "filed": row["filed_date"], "accession": row["accession"]}
            previous = values[key].get(row["end_date"])
            if previous is None or rank > previous[0]:
                values[key][row["end_date"]] = (rank, float(value), proof)
    periods = sorted({end for key in ANNUAL for end in values[key]}, reverse=True)
    if not periods:
        return {"period_end": None, "prior_end": None, "values": {}, "prior": {},
                "evidence": {}, "missing": ["annual_us_gaap_facts"]}
    period = periods[0]
    prior = next((p for p in periods[1:] if 330 <= (date.fromisoformat(period) - date.fromisoformat(p)).days <= 400), None)
    current = {key: entries[period][1] for key, entries in values.items() if period in entries}
    previous = {key: entries[prior][1] for key, entries in values.items() if prior and prior in entries}
    evidence = {key: entries[period][2] for key, entries in values.items() if period in entries}
    if "operating_cash" in current and "capex" in current:
        current["free_cash_flow"] = current["operating_cash"] - current["capex"]
    if "operating_cash" in previous and "capex" in previous:
        previous["free_cash_flow"] = previous["operating_cash"] - previous["capex"]
    missing = [key for key in TAGS if key not in current]
    return {"period_end": period, "prior_end": prior, "values": current, "prior": previous,
            "evidence": evidence, "missing": missing}
