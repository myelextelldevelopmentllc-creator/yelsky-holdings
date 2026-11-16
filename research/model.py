"""Source-linked, editable company valuation workbooks generated from SEC facts."""
from __future__ import annotations

import json
import math
from datetime import date
from pathlib import Path

from .metrics import annual_metrics
from .screening import classify_business
from .sector_models import build_workbook as build_sector_workbook

RANGES = {
    "revenue_growth": (-0.3, 0.5), "operating_margin": (-1, 1),
    "tax_rate": (0, 0.6), "fcff_to_nopat": (-5, 5),
    "discount_rate": (0.01, 1), "terminal_growth": (-0.05, 0.10),
    "ev_ebitda_multiple": (0, 100), "ebitda_margin": (-1, 2),
    "net_debt": (-1e15, 1e15), "shares": (0, 1e15),
    "years": (1, 15),
}


def _assumptions(values: dict, overrides: Path | None) -> tuple[dict, list[str]]:
    warnings = []
    revenue, ebit = values["revenue"], values["operating_income"]
    growth = values.get("revenue_growth", .05)
    pretax, taxes = values.get("pretax_income"), values.get("tax_expense")
    effective_tax = (taxes / pretax if pretax and pretax > 0 and taxes is not None else None)
    if effective_tax is None or not 0 <= effective_tax <= .6:
        effective_tax = .25
        warnings.append("Tax rate is an editable illustrative 25% assumption")
    nopat = ebit * (1 - effective_tax)
    fcf = values["free_cash_flow"]
    depreciation = values.get("depreciation_amortization")
    ebitda_margin = ((ebit + depreciation) / revenue
                     if depreciation is not None and revenue > 0 else 0)
    if depreciation is None:
        warnings.append("EBITDA multiple scenario needs a filed depreciation/amortization fact or an analyst-supplied EBITDA margin")
    if nopat > 0:
        conversion = max(-5, min(5, fcf / nopat))
    else:
        conversion = .7
        warnings.append("FCFF conversion is illustrative because NOPAT is nonpositive")
    debt = values.get("debt_current"), values.get("debt_noncurrent"), values.get("cash")
    if all(v is not None for v in debt):
        net_debt = debt[0] + debt[1] - debt[2]
    else:
        net_debt = 0
        warnings.append("Net debt defaults to zero; verify debt and cash before interpreting equity value")
    defaults = {"revenue_growth": max(-.2, min(.2, growth)),
                "operating_margin": ebit / revenue, "tax_rate": effective_tax,
                "fcff_to_nopat": conversion, "discount_rate": .10,
                "terminal_growth": .02, "ev_ebitda_multiple": 10.0,
                "ebitda_margin": ebitda_margin,
                "net_debt": net_debt, "shares": 0, "years": 5}
    warnings.append("Growth, discount rate and terminal growth are editable scenario assumptions")
    if overrides:
        user = json.loads(Path(overrides).read_text(encoding="utf-8"))
        if not isinstance(user, dict) or set(user) - set(RANGES):
            raise ValueError("Assumptions must be a JSON object with recognized model parameters")
        defaults.update(user)
    for key, (low, high) in RANGES.items():
        value = defaults[key]
        if (isinstance(value, bool) or not isinstance(value, (int, float))
                or not math.isfinite(value) or not low <= value <= high
                or (key == "years" and not isinstance(value, int))):
            raise ValueError(f"Invalid {key}; expected {low} to {high}")
    if defaults["terminal_growth"] >= defaults["discount_rate"]:
        raise ValueError("terminal_growth must be lower than discount_rate")
    if defaults["shares"] == 0:
        warnings.append("Per-share value is blank until verified diluted shares are entered")
    return defaults, warnings


def build_model(db, ticker: str, as_of: str, output: Path,
                overrides: Path | None = None, exchange: str | None = None) -> dict:
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Alignment, Font, PatternFill
        from openpyxl.utils import get_column_letter
        from openpyxl.workbook.properties import CalcProperties
    except ImportError as exc:
        raise RuntimeError("Install Excel support: python3 -m pip install -e '.[modeling]'") from exc
    as_of = date.fromisoformat(as_of).isoformat()
    snapshot = db.execute("SELECT snapshot_id FROM listing_snapshots "
                          "ORDER BY created_at DESC,snapshot_id DESC LIMIT 1").fetchone()
    if not snapshot:
        raise ValueError("Build the universe before searching for a company")
    matches = db.execute("SELECT l.ticker,l.exchange,l.security_name,l.cik,i.sic "
                         "FROM listing_observations l JOIN issuers i ON i.cik=l.cik "
                         "WHERE l.snapshot_id=? AND l.ticker=? AND l.classification='candidate_common' "
                         "AND (? IS NULL OR l.exchange=?)",
                         (snapshot[0], ticker.strip().upper(), exchange, exchange)).fetchall()
    if len(matches) != 1:
        raise ValueError("Ticker needs exactly one common-share listing; check --exchange or universe")
    listing = matches[0]
    metrics = annual_metrics(db, listing["cik"], as_of)
    category = classify_business(listing["sic"] or "", listing["security_name"],
                                 metrics["values"].get("revenue"))
    values = dict(metrics["values"])
    if (metrics["period_end"] is None or
            (date.fromisoformat(as_of) - date.fromisoformat(metrics["period_end"])).days > 540):
        raise ValueError("Recent annual SEC facts are required for the model")
    if category != "operating":
        return build_sector_workbook(listing["ticker"], category, as_of, metrics["period_end"],
                                     values, metrics["evidence"], output, overrides, metrics["prior"])
    if any(values.get(key) is None for key in
           ("revenue", "operating_income", "free_cash_flow")) or values["revenue"] <= 0:
        raise ValueError("Model needs SEC revenue, operating income and cash flow/capex facts")
    previous_revenue = metrics["prior"].get("revenue")
    if previous_revenue and previous_revenue > 0:
        values["revenue_growth"] = values["revenue"] / previous_revenue - 1
    assumptions, warnings = _assumptions(values, overrides)
    wb = Workbook()
    wb.calculation = CalcProperties(calcMode="auto", fullCalcOnLoad=True)
    sources = wb.active
    sources.title = "Sources"
    sources.append(["YELSKY HOLDINGS — SEC source facts", "Value / USD", "Period", "SEC tag", "Filed", "Accession"])
    source_keys = ["revenue", "operating_income", "net_income", "operating_cash", "capex",
                   "depreciation_amortization", "free_cash_flow", "assets", "liabilities", "cash", "debt_current",
                   "debt_noncurrent", "pretax_income", "tax_expense"]
    for key in source_keys:
        proof = metrics["evidence"].get(key, {})
        sources.append([key, values.get(key), metrics["period_end"], proof.get("tag"),
                        proof.get("filed"), proof.get("accession")])
    sources.append(["Issuer", str(listing["security_name"]), "CIK", listing["cik"]])
    sources.append(["As of", as_of, "Universe snapshot", snapshot[0]])
    sources.append(["FCF definition", "Operating cash minus capex; cash flow is not FCFF"])
    source_row = {key: idx + 2 for idx, key in enumerate(source_keys)}

    inputs = wb.create_sheet("Assumptions")
    inputs.append(["Editable scenario inputs", "Value", "Basis"])
    labels = [
        ("revenue_growth", "Revenue growth", "Prior year change, capped at ±20% by default"),
        ("operating_margin", "Operating margin", "Latest SEC year"),
        ("tax_rate", "Tax rate", "SEC effective rate or illustrative default"),
        ("fcff_to_nopat", "FCFF / NOPAT", "Proxy from SEC FCF; excludes working capital and financing adjustments"),
        ("discount_rate", "Discount rate", "Editable illustrative scenario"),
        ("terminal_growth", "Terminal growth", "Editable illustrative scenario"),
        ("net_debt", "Net debt USD", "SEC balances if complete, otherwise zero placeholder"),
        ("shares", "Diluted shares", "Enter verified share count for per-share scenario"),
        ("years", "Forecast years", "Generated at workbook creation"),
        ("ev_ebitda_multiple", "Exit EV / EBITDA", "Editable analyst scenario; not a sourced peer multiple"),
        ("ebitda_margin", "EBITDA margin", "SEC operating income plus depreciation/amortization when available"),
    ]
    for key, label, basis in labels:
        inputs.append([label, assumptions[key], basis])
    inputs.append(["Caution", "Scenario output is not a price target or investment recommendation"])
    for warning in warnings:
        inputs.append(["Review", warning])

    forecast = wb.create_sheet("Forecast")
    forecast.append(["USD", "SEC base", *range(1, assumptions["years"] + 1)])
    for label in ("Revenue", "Operating income", "Cash taxes", "NOPAT", "FCFF proxy",
                  "Discount factor", "Present value of FCFF", "EBITDA scenario"):
        forecast.append([label])
    forecast["B2"] = f"=Sources!B{source_row['revenue']}"
    forecast["B3"] = f"=Sources!B{source_row['operating_income']}"
    forecast["B4"] = "=B3*Assumptions!$B$4"
    forecast["B5"] = "=B3-B4"
    forecast["B6"] = f"=Sources!B{source_row['free_cash_flow']}"
    for year in range(1, assumptions["years"] + 1):
        column = get_column_letter(year + 2)
        prior = get_column_letter(year + 1)
        forecast[f"{column}2"] = f"={prior}2*(1+Assumptions!$B$2)"
        forecast[f"{column}3"] = f"={column}2*Assumptions!$B$3"
        forecast[f"{column}4"] = f"={column}3*Assumptions!$B$4"
        forecast[f"{column}5"] = f"={column}3-{column}4"
        forecast[f"{column}6"] = f"={column}5*Assumptions!$B$5"
        forecast[f"{column}7"] = f"=1/(1+Assumptions!$B$6)^{year}"
        forecast[f"{column}8"] = f"={column}6*{column}7"
        forecast[f"{column}9"] = f"={column}2*Assumptions!$B$12"

    valuation = wb.create_sheet("Valuation")
    end = get_column_letter(assumptions["years"] + 2)
    rows = [
        ("PV forecast FCFF", f"=SUM(Forecast!C8:{end}8)"),
        ("Terminal value", f"=Forecast!{end}6*(1+Assumptions!B7)/(Assumptions!B6-Assumptions!B7)"),
        ("PV terminal value", f"=B3*Forecast!{end}7"),
        ("Enterprise value scenario", "=B2+B4"),
        ("Less net debt", "=Assumptions!B8"),
        ("Equity value scenario", "=B5-B6"),
        ("Verified diluted shares", "=Assumptions!B9"),
        ("Scenario value per share", '=IF(B8>0,B7/B8,"Enter shares")'),
    ]
    valuation.append(["Scenario DCF (USD)", "Formula / value"])
    for item in rows:
        valuation.append(list(item))
    valuation.append(["Exit EV / EBITDA enterprise value",
                      f'=IF(Forecast!{end}9>0,Forecast!{end}9*Assumptions!B11,"EBITDA unavailable")'])
    valuation.append(["Exit EV / EBITDA equity value", '=IF(ISNUMBER(B10),B10-Assumptions!B8,"")'])
    valuation.append(["Exit EV / EBITDA per share",
                      '=IF(AND(ISNUMBER(B11),Assumptions!B9>0),B11/Assumptions!B9,"Enter verified shares")'])
    valuation.append(["Method", "FCFF proxy = NOPAT × editable conversion ratio; review cash, debt and shares"])
    valuation.append(["Source cutoff", as_of])

    dark, accent = "102A43", "197B75"
    for sheet in wb:
        sheet.freeze_panes = "B2"
        sheet.column_dimensions["A"].width = 34
        sheet.column_dimensions["B"].width = 24
        for letter in ("C", "D", "E", "F"):
            sheet.column_dimensions[letter].width = 25
        for cell in sheet[1]:
            cell.fill = PatternFill("solid", fgColor=dark)
            cell.font = Font(color="FFFFFF", bold=True)
        for cell in sheet["B"][1:]:
            if isinstance(cell.value, (int, float)):
                cell.number_format = "#,##0.00;[Red](#,##0.00)"
        if sheet == inputs:
            for row in range(2, 13):
                cell = sheet.cell(row, 2)
                cell.fill = PatternFill("solid", fgColor="EAF5F2")
                cell.font = Font(color=accent, bold=True)
                if row in (2, 3, 4, 5, 6, 7, 12):
                    cell.number_format = "0.0%"
                elif row == 11:
                    cell.number_format = "0.0x"
        if sheet == sources:
            sheet.column_dimensions["F"].width = 28
    for sheet in (forecast, valuation):
        for row in sheet.iter_rows(min_row=2, min_col=2):
            for cell in row:
                if cell.data_type == "f":
                    cell.number_format = "#,##0.00;[Red](#,##0.00)"
                    cell.alignment = Alignment(horizontal="right")
    output = Path(output)
    if output.suffix.lower() != ".xlsx":
        raise ValueError("Model output must be an .xlsx file")
    output.parent.mkdir(parents=True, exist_ok=True)
    wb.save(output)
    return {"ticker": listing["ticker"], "cik": listing["cik"], "as_of": as_of,
            "period_end": metrics["period_end"], "model": str(output), "warnings": warnings}
