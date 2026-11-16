"""Sector model inputs and calculations using SEC facts plus explicit assumptions."""
from __future__ import annotations

import math
import json
from pathlib import Path


MODEL_CATEGORIES = {
    "bank_or_broker": "residual_income",
    "insurer": "residual_income",
    "reit": "ffo_multiple",
    "pre_revenue_biotech": "rnpv_runway",
    "utility": "dividend_discount",
}


def model_spec(category: str, values: dict, prior: dict | None = None) -> dict:
    if category in ("bank_or_broker", "insurer"):
        equity, income = values.get("equity"), values.get("net_income")
        if equity is None or equity <= 0 or income is None:
            return {"reason": "Positive reported equity and net income are required for a residual-income scenario"}
        kind = "bank or broker-dealer" if category == "bank_or_broker" else "insurer"
        return {
            "model_type": "residual_income",
            "defaults": {"roe": max(-2, min(2, income / equity)), "cost_of_equity": .10,
                         "terminal_growth": .02, "retention_rate": .65, "years": 5, "shares": 0},
            "warnings": [f"Simplified {kind} residual-income scenario; regulatory capital, asset quality, reserves, and segment disclosures are not modeled.",
                         "ROE is latest net income divided by reported ending equity; verify average common equity and preferred claims."],
        }
    if category == "reit":
        income, da = values.get("net_income"), values.get("depreciation_amortization")
        if income is None or da is None:
            return {"reason": "GAAP net income and depreciation/amortization are required for an FFO proxy"}
        ffo = income + da
        if ffo <= 0:
            return {"reason": "A positive GAAP net-income-plus-D&A proxy is required for the FFO multiple scenario"}
        prior = prior or {}
        prior_ffo = prior.get("net_income")
        if prior_ffo is not None and prior.get("depreciation_amortization") is not None:
            prior_ffo += prior["depreciation_amortization"]
        growth = (ffo / prior_ffo - 1
                  if prior_ffo is not None and prior_ffo > 0 and ffo > 0 else .03)
        return {
            "model_type": "ffo_multiple",
            "defaults": {"ffo_growth": max(-.5, min(1, growth)), "exit_ffo_multiple": 15.0,
                         "discount_rate": .10, "years": 5, "shares": 0},
            "warnings": ["FFO is a simplified proxy (GAAP net income plus depreciation/amortization), not Nareit FFO; property-sale gains, joint ventures, and preferred claims are not adjusted."],
        }
    if category == "pre_revenue_biotech":
        cash = values.get("cash")
        if cash is None:
            return {"reason": "Reported cash is required to calculate a cash-runway scenario"}
        debts = (values.get("debt_current"), values.get("debt_noncurrent"))
        debt = sum(debts) if all(value is not None for value in debts) else 0
        burn = max(0, -(values.get("operating_cash") or 0))
        warnings = ["Pipeline risk-adjusted NPV is a manual analyst input; SEC financial statements do not provide a defensible drug-level probability model."]
        if not all(value is not None for value in debts):
            warnings.append("Debt is incomplete; net cash may be overstated.")
        return {
            "model_type": "rnpv_runway",
            "defaults": {"annual_cash_burn": burn, "pipeline_rnpv": 0.0,
                         "cash": cash, "debt": debt, "shares": 0},
            "warnings": warnings,
        }
    if category == "utility":
        return {
            "model_type": "dividend_discount",
            "defaults": {"dividend_per_share": 0.0, "dividend_growth": .02,
                         "cost_of_equity": .10, "terminal_growth": .02, "years": 5, "shares": 0},
            "warnings": ["Dividend per share is an analyst input because the current SEC import does not reconcile a declared dividend to current diluted shares.",
                         "This dividend-discount scenario does not model regulatory rate base or allowed returns."],
        }
    return {"reason": "No sector-specific model is configured for this business category"}


RANGES = {
    "residual_income": {
        "roe": (-2, 2), "cost_of_equity": (.01, 1), "terminal_growth": (-.05, .10),
        "retention_rate": (0, 1), "years": (1, 15), "shares": (0, 1e15),
    },
    "ffo_multiple": {
        "ffo_growth": (-.5, 1), "exit_ffo_multiple": (0, 100),
        "discount_rate": (.01, 1), "years": (1, 15), "shares": (0, 1e15),
    },
    "rnpv_runway": {
        "annual_cash_burn": (0, 1e15), "pipeline_rnpv": (0, 1e15),
        "cash": (0, 1e15), "debt": (0, 1e15), "shares": (0, 1e15),
    },
    "dividend_discount": {
        "dividend_per_share": (0, 1e9), "dividend_growth": (-.5, 1),
        "cost_of_equity": (.01, 1), "terminal_growth": (-.5, .99),
        "years": (1, 15), "shares": (0, 1e15),
    },
}


def calculate(model_type: str, facts: dict, assumptions: dict) -> dict:
    if model_type not in RANGES or set(assumptions) != set(RANGES[model_type]):
        raise ValueError("Model type or assumption set is invalid")
    for key, (low, high) in RANGES[model_type].items():
        value = assumptions[key]
        if (isinstance(value, bool) or not isinstance(value, (int, float))
                or not math.isfinite(value) or not low <= value <= high
                or (key == "years" and not isinstance(value, int))):
            raise ValueError(f"Invalid {key}; expected {low} to {high}")
    years = assumptions.get("years")
    shares = assumptions["shares"]
    if model_type in ("residual_income", "dividend_discount"):
        rate = assumptions["cost_of_equity"]
        if assumptions["terminal_growth"] >= rate:
            raise ValueError("terminal_growth must be lower than cost_of_equity")
    if model_type == "residual_income":
        book = facts.get("equity")
        if book is None or book <= 0:
            raise ValueError("Positive reported equity is required")
        forecast, present_value, book_value = [], 0.0, book
        for year in range(1, years + 1):
            residual_income = (assumptions["roe"] - assumptions["cost_of_equity"]) * book_value
            discounted = residual_income / (1 + assumptions["cost_of_equity"]) ** year
            forecast.append({"year": year, "beginning_book": book_value,
                             "residual_income": residual_income, "present_value": discounted})
            present_value += discounted
            book_value *= 1 + assumptions["roe"] * assumptions["retention_rate"]
        final_ri = forecast[-1]["residual_income"]
        terminal = final_ri * (1 + assumptions["terminal_growth"]) / (
            assumptions["cost_of_equity"] - assumptions["terminal_growth"])
        equity_value = book + present_value + terminal / (1 + assumptions["cost_of_equity"]) ** years
        return {"forecast": forecast, "equity_value": equity_value,
                "per_share": equity_value / shares if shares else None}
    if model_type == "ffo_multiple":
        ffo = facts.get("ffo_proxy")
        if ffo is None or ffo <= 0:
            raise ValueError("Positive FFO proxy is required")
        projected = ffo * (1 + assumptions["ffo_growth"]) ** years
        equity_value = projected * assumptions["exit_ffo_multiple"] / (
            1 + assumptions["discount_rate"]) ** years
        return {"base_ffo": ffo, "projected_ffo": projected, "equity_value": equity_value,
                "per_share": equity_value / shares if shares else None}
    if model_type == "rnpv_runway":
        cash, burn, debt, pipeline = (assumptions[key] for key in
                                      ("cash", "annual_cash_burn", "debt", "pipeline_rnpv"))
        runway = cash / burn if burn > 0 else None
        equity_value = cash - debt + pipeline
        return {"cash_runway_years": runway, "net_cash": cash - debt,
                "equity_value": equity_value, "per_share": equity_value / shares if shares else None}
    dividend = assumptions["dividend_per_share"]
    growth, rate, terminal_growth = (assumptions[key] for key in
                                     ("dividend_growth", "cost_of_equity", "terminal_growth"))
    forecast, present_value, payment = [], 0.0, dividend
    for year in range(1, years + 1):
        payment *= 1 + growth
        discounted = payment / (1 + rate) ** year
        forecast.append({"year": year, "dividend_per_share": payment, "present_value": discounted})
        present_value += discounted
    if dividend <= 0:
        return {"forecast": forecast, "per_share": None, "equity_value": None}
    terminal = payment * (1 + terminal_growth) / (rate - terminal_growth)
    per_share = present_value + terminal / (1 + rate) ** years
    return {"forecast": forecast, "per_share": per_share,
            "equity_value": per_share * shares if shares else None}


def build_workbook(ticker: str, category: str, as_of: str, period_end: str,
                   values: dict, evidence: dict, output: Path,
                   overrides: Path | None = None, prior: dict | None = None) -> dict:
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill
        from openpyxl.utils import get_column_letter
        from openpyxl.workbook.properties import CalcProperties
    except ImportError as exc:
        raise RuntimeError("Install Excel support: python3 -m pip install -e '.[modeling]'") from exc
    spec = model_spec(category, values, prior)
    if "defaults" not in spec:
        raise ValueError(spec["reason"])
    assumptions = dict(spec["defaults"])
    if overrides:
        user = json.loads(Path(overrides).read_text(encoding="utf-8"))
        if not isinstance(user, dict) or set(user) - set(assumptions):
            raise ValueError("Assumptions must be a JSON object with recognized parameters for this sector model")
        assumptions.update(user)
    facts = dict(values)
    if category == "reit":
        facts["ffo_proxy"] = values["net_income"] + values["depreciation_amortization"]
    calculate(spec["model_type"], facts, assumptions)
    output = Path(output)
    if output.suffix.lower() != ".xlsx":
        raise ValueError("Model output must be an .xlsx file")

    wb = Workbook()
    wb.calculation = CalcProperties(calcMode="auto", fullCalcOnLoad=True)
    sources = wb.active
    sources.title = "Sources"
    sources.append(["YELSKY HOLDINGS — SEC facts", "Value", "Period", "SEC tag", "Filed", "Accession"])
    source_keys = {
        "residual_income": ("equity", "net_income", "assets", "liabilities"),
        "ffo_multiple": ("net_income", "depreciation_amortization"),
        "rnpv_runway": ("cash", "debt_current", "debt_noncurrent", "operating_cash"),
        "dividend_discount": (),
    }[spec["model_type"]]
    source_rows = {}
    for key in source_keys:
        source_rows[key] = sources.max_row + 1
        proof = evidence.get(key, {})
        sources.append([key, values.get(key), period_end, proof.get("tag"),
                        proof.get("filed"), proof.get("accession")])
    if spec["model_type"] == "ffo_multiple":
        source_rows["ffo_proxy"] = sources.max_row + 1
        sources.append(["FFO proxy (net income + D&A)", None, period_end,
                        "calculated proxy; not Nareit FFO", "", ""])
        sources.cell(source_rows["ffo_proxy"], 2).value = (
            f"=B{source_rows['net_income']}+B{source_rows['depreciation_amortization']}")
    sources.append(["Ticker", ticker, "As of", as_of])
    sources.append(["Category", category])

    inputs = wb.create_sheet("Assumptions")
    inputs.append(["Editable model assumptions", "Value"])
    assumption_rows = {}
    for key, value in assumptions.items():
        assumption_rows[key] = inputs.max_row + 1
        inputs.append([key.replace("_", " "), value])
    for warning in spec["warnings"]:
        inputs.append(["Review", warning])

    forecast = wb.create_sheet("Forecast")
    valuation = wb.create_sheet("Valuation")
    model_type = spec["model_type"]
    if model_type == "residual_income":
        forecast.append(["Year", "Beginning book value", "ROE", "Residual income", "Discount factor", "PV residual income"])
        for year in range(1, assumptions["years"] + 1):
            row = forecast.max_row + 1
            forecast.append([year])
            forecast.cell(row, 2).value = (f"=Sources!B{source_rows['equity']}" if year == 1
                                           else f"=B{row-1}*(1+Assumptions!$B${assumption_rows['roe']}*Assumptions!$B${assumption_rows['retention_rate']})")
            forecast.cell(row, 3).value = f"=Assumptions!$B${assumption_rows['roe']}"
            forecast.cell(row, 4).value = f"=(C{row}-Assumptions!$B${assumption_rows['cost_of_equity']})*B{row}"
            forecast.cell(row, 5).value = f"=1/(1+Assumptions!$B${assumption_rows['cost_of_equity']})^A{row}"
            forecast.cell(row, 6).value = f"=D{row}*E{row}"
        last = forecast.max_row
        valuation.append(["Residual-income scenario", "Value"])
        valuation.append(["Reported book value", f"=Sources!B{source_rows['equity']}"])
        valuation.append(["PV forecast residual income", f"=SUM(Forecast!F2:F{last})"])
        valuation.append(["PV terminal residual income",
                          f"=Forecast!D{last}*(1+Assumptions!B${assumption_rows['terminal_growth']})/"
                          f"(Assumptions!B${assumption_rows['cost_of_equity']}-Assumptions!B${assumption_rows['terminal_growth']})/"
                          f"(1+Assumptions!B${assumption_rows['cost_of_equity']})^{assumptions['years']}"])
        valuation.append(["Equity value", "=SUM(B2:B4)"])
        valuation.append(["Per-share value", f'=IF(Assumptions!B${assumption_rows["shares"]}>0,B5/Assumptions!B${assumption_rows["shares"]},"Enter verified shares")'])
    elif model_type == "ffo_multiple":
        forecast.append(["Year", "Projected FFO proxy"])
        for year in range(1, assumptions["years"] + 1):
            row = forecast.max_row + 1
            forecast.append([year, f"=Sources!B{source_rows['ffo_proxy']}*(1+Assumptions!$B${assumption_rows['ffo_growth']})^A{row}"])
        last = forecast.max_row
        valuation.append(["FFO multiple scenario", "Value"])
        valuation.append(["Projected terminal FFO", f"=Forecast!B{last}"])
        valuation.append(["Exit multiple", f"=Assumptions!B${assumption_rows['exit_ffo_multiple']}"])
        valuation.append(["Discounted equity value", f"=B2*B3/(1+Assumptions!B${assumption_rows['discount_rate']})^{assumptions['years']}"])
        valuation.append(["Per-share value", f'=IF(Assumptions!B${assumption_rows["shares"]}>0,B4/Assumptions!B${assumption_rows["shares"]},"Enter verified shares")'])
    elif model_type == "rnpv_runway":
        valuation.append(["Biotech runway and manual pipeline scenario", "Value"])
        valuation.append(["Cash runway years", f'=IF(Assumptions!B${assumption_rows["annual_cash_burn"]}>0,Assumptions!B${assumption_rows["cash"]}/Assumptions!B${assumption_rows["annual_cash_burn"]},"No current burn")'])
        valuation.append(["Net cash", f"=Assumptions!B${assumption_rows['cash']}-Assumptions!B${assumption_rows['debt']}"])
        valuation.append(["Manual pipeline rNPV", f"=Assumptions!B${assumption_rows['pipeline_rnpv']}"])
        valuation.append(["Equity scenario", "=SUM(B3:B4)"])
        valuation.append(["Per-share scenario", f'=IF(Assumptions!B${assumption_rows["shares"]}>0,B5/Assumptions!B${assumption_rows["shares"]},"Enter verified shares")'])
    else:
        forecast.append(["Year", "Dividend per share", "PV dividend"])
        for year in range(1, assumptions["years"] + 1):
            row = forecast.max_row + 1
            forecast.append([year,
                             f"=Assumptions!$B${assumption_rows['dividend_per_share']}*(1+Assumptions!$B${assumption_rows['dividend_growth']})^A{row}",
                             f"=B{row}/(1+Assumptions!$B${assumption_rows['cost_of_equity']})^A{row}"])
        last = forecast.max_row
        valuation.append(["Dividend-discount scenario", "Value"])
        valuation.append(["PV forecast dividends", f"=SUM(Forecast!C2:C{last})"])
        valuation.append(["PV terminal value", f"=Forecast!B{last}*(1+Assumptions!B${assumption_rows['terminal_growth']})/"
                          f"(Assumptions!B${assumption_rows['cost_of_equity']}-Assumptions!B${assumption_rows['terminal_growth']})/"
                          f"(1+Assumptions!B${assumption_rows['cost_of_equity']})^{assumptions['years']}"])
        valuation.append(["Per-share value", f'=IF(Assumptions!B${assumption_rows["dividend_per_share"]}>0,SUM(B2:B3),"Enter dividend per-share assumption")'])
        valuation.append(["Equity value", f'=IF(AND(ISNUMBER(B4),Assumptions!B${assumption_rows["shares"]}>0),B4*Assumptions!B${assumption_rows["shares"]},"Enter verified shares")'])

    for sheet in wb:
        sheet.freeze_panes = "B2"
        sheet.column_dimensions["A"].width = 38
        for column in range(2, sheet.max_column + 1):
            sheet.column_dimensions[get_column_letter(column)].width = 25
        for cell in sheet[1]:
            cell.fill = PatternFill("solid", fgColor="102A43")
            cell.font = Font(color="FFFFFF", bold=True)
    output.parent.mkdir(parents=True, exist_ok=True)
    wb.save(output)
    return {"ticker": ticker, "model": str(output), "model_type": model_type,
            "as_of": as_of, "warnings": spec["warnings"]}
