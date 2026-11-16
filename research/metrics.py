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
    "depreciation_amortization": ("DepreciationDepletionAndAmortization",
                                  "DepreciationDepletionAndAmortizationPropertyPlantAndEquipment"),
    "assets": ("Assets",),
    "liabilities": ("Liabilities",),
    "gross_profit": ("GrossProfit",),
    "cost_of_revenue": ("CostOfRevenue", "CostOfGoodsAndServicesSold"),
    "research_development": ("ResearchAndDevelopmentExpense",),
    "selling_general_administrative": ("SellingGeneralAndAdministrativeExpense",),
    "interest_expense": ("InterestExpenseNonOperating", "InterestExpense"),
    "current_assets": ("AssetsCurrent",),
    "current_liabilities": ("LiabilitiesCurrent",),
    "property_plant_equipment": ("PropertyPlantAndEquipmentNet",),
    "retained_earnings": ("RetainedEarningsAccumulatedDeficit",),
    "investing_cash": ("NetCashProvidedByUsedInInvestingActivities",),
    "financing_cash": ("NetCashProvidedByUsedInFinancingActivities",),
    "pretax_income": ("IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest", "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments"),
    "tax_expense": ("IncomeTaxExpenseBenefit",),
    "equity": ("StockholdersEquity",),
    "cash": ("CashAndCashEquivalentsAtCarryingValue",),
    "debt_current": ("LongTermDebtCurrent",),
    "debt_noncurrent": ("LongTermDebtNoncurrent",),
}
ANNUAL = {"revenue", "operating_income", "net_income", "operating_cash", "capex",
          "depreciation_amortization", "gross_profit", "pretax_income", "tax_expense",
          "cost_of_revenue", "research_development", "selling_general_administrative",
          "interest_expense", "investing_cash", "financing_cash"}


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
                "evidence": {}, "missing": ["annual_us_gaap_facts"], "history": []}
    period = periods[0]
    comparable = [period]
    for candidate in periods[1:]:
        if 330 <= (date.fromisoformat(comparable[-1]) - date.fromisoformat(candidate)).days <= 400:
            comparable.append(candidate)
        if len(comparable) >= 6:
            break
    prior = comparable[1] if len(comparable) > 1 else None
    history = []
    for end_date in comparable:
        item = {key: entries[end_date][1] for key, entries in values.items() if end_date in entries}
        if "operating_cash" in item and "capex" in item:
            item["free_cash_flow"] = item["operating_cash"] - item["capex"]
        history.append({"period_end": end_date, "values": item,
                        "evidence": {key: entries[end_date][2] for key, entries in values.items() if end_date in entries}})
    current = history[0]["values"]
    previous = history[1]["values"] if prior else {}
    evidence = {key: entries[period][2] for key, entries in values.items() if period in entries}
    missing = [key for key in TAGS if key not in current]
    return {"period_end": period, "prior_end": prior, "values": current, "prior": previous,
            "evidence": evidence, "missing": missing, "history": history}
