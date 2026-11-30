"""Reviewed annual operating-company factor formulas, offline only.

Inputs are complete caller-reviewed consolidated annual records, not a source
adapter. No database, provider, price, accounting or FX infrastructure changes.
"""
from __future__ import annotations

from datetime import timedelta, timezone
from decimal import Context, Decimal, ROUND_HALF_EVEN, localcontext
from fractions import Fraction
import json

from .quant_reliability import _day, _hash, _json, _label, _number, _time

METHOD = "reviewed-operating-annual-v2"
PRECISION = 12
FIELDS = frozenset({"revenue", "operating_income", "gross_profit", "net_income",
                    "operating_cash", "capex", "assets", "liabilities", "cash",
                    "debt_current", "debt_noncurrent", "equity",
                    "pretax_income", "tax_expense"})
RATIOS = {
    "operating_margin": ("operating_income", "revenue"),
    "gross_margin": ("gross_profit", "revenue"),
    "net_margin": ("net_income", "revenue"),
    "liabilities_to_assets": ("liabilities", "assets"),
    "cash_conversion": ("operating_cash", "net_income"),
    "return_on_assets": ("net_income", "assets"),
    "asset_turnover": ("revenue", "assets"),
    "cash_to_assets": ("cash", "assets"),
    "capex_intensity": ("capex", "revenue"),
}
GROWTH = {"revenue_growth_1y": "revenue",
          "operating_cash_growth": "operating_cash",
          "fcf_growth_1y": "free_cash_flow"}
FACTORS = tuple(sorted(set(RATIOS) | set(GROWTH) | {
    "fcf_margin", "fcf_consistency", "operating_margin_stability",
    "roic_estimate", "revenue_cagr_3y", "revenue_cagr_5y"}))


def _decimal(value):
    with localcontext(Context(prec=60, rounding=ROUND_HALF_EVEN)):
        return Decimal(value.numerator) / Decimal(value.denominator)


def _format(value):
    if isinstance(value, Fraction):
        # Round the exact rational directly, avoiding double rounding.
        integer = round(value * 10 ** PRECISION)
        sign = "-" if integer < 0 else ""
        whole, fractional = divmod(abs(integer), 10 ** PRECISION)
        return f"{sign}{whole}.{fractional:0{PRECISION}d}"
    with localcontext(Context(prec=60, rounding=ROUND_HALF_EVEN)):
        rounded = value.quantize(Decimal(1).scaleb(-PRECISION))
        return format(abs(rounded) if rounded == 0 else rounded, "f")


def _cutoff(value, as_of):
    parsed = _time(value)
    if parsed.astimezone(timezone.utc).date() > as_of:
        raise ValueError("cutoff after decision date")
    return parsed


def _periods(bundle):
    decision = _day(bundle["as_of"])
    public = _cutoff(bundle["as_of_public"], decision)
    known = _cutoff(bundle["as_of_known"], decision)
    _label(bundle["issuer_id"])
    _label(bundle["basis"])
    _label(bundle["currency"])
    _label(bundle["evidence"])
    if bundle["category"] != "operating" or bundle["complete_reviewed"] is not True:
        raise ValueError("reviewed operating-company annual bundle required")
    bundle_review = _time(bundle["reviewed_at"])
    if bundle_review > known:
        raise ValueError("bundle review unavailable at knowledge cutoff")
    ids, eligible = set(), {}
    for record in bundle["records"]:
        revision = _label(record["revision"])
        if revision in ids:
            raise ValueError("duplicate annual revision")
        ids.add(revision)
        _label(record["evidence"])
        start, end = _day(record["period_start"]), _day(record["period_end"])
        year = record["fiscal_year"]
        if type(year) is not int or not 1 <= year <= 9999:
            raise ValueError("invalid fiscal-year label")
        if end < start:
            raise ValueError("reversed fiscal period")
        released, observed = _time(record["public_at"]), _time(record["known_at"])
        if end > decision or released > public or observed > known:
            continue
        # Only the declared normalization basis/currency is eligible. A
        # different basis must never silently replace an older same-basis row.
        if record["basis"] != bundle["basis"] or record["currency"] != bundle["currency"]:
            continue
        if released.astimezone(timezone.utc).date() < end or observed < released:
            raise ValueError("invalid annual release/knowledge chronology")
        if record["reviewed"] is not True:
            continue
        review = _time(record["reviewed_at"])
        if review < observed:
            raise ValueError("annual review predates local knowledge")
        if review > known:
            continue
        eligible.setdefault(year, []).append((released, record))
    selected = {}
    for year, versions in eligible.items():
        latest = max(x[0] for x in versions)
        matches = [x[1] for x in versions if x[0] == latest]
        selected[year] = matches[0] if len(matches) == 1 else None
    return selected


def _values(record):
    if record is None:
        return {}
    values = record["values"]
    if not isinstance(values, dict) or set(values) - FIELDS:
        raise ValueError("unexpected normalized field")
    result = {k: _number(v) for k, v in values.items() if v is not None}
    for name in ("capex", "assets", "liabilities", "cash", "debt_current", "debt_noncurrent"):
        if name in result and result[name] < 0:
            # Do not apply abs() to signed/reversed or ambiguous inputs.
            del result[name]
    if "operating_cash" in result and "capex" in result:
        result["free_cash_flow"] = result["operating_cash"] - result["capex"]
    return result


def _window(selected, year, length):
    rows = []
    for current in range(year, year - length, -1):
        if current not in selected:
            return None, "missing_fiscal_year"
        record = selected[current]
        if record is None:
            return None, "ambiguous_annual_revision"
        start, end = _day(record["period_start"]), _day(record["period_end"])
        if not 330 <= (end - start).days + 1 <= 380:
            return None, "nonannual_fiscal_period"
        if rows:
            newer_start = _day(rows[-1]["period_start"])
            if end + timedelta(days=1) != newer_start:
                return None, "noncontiguous_fiscal_periods"
        rows.append(record)
    return rows, None


def factor_method(basis, history_years):
    """Separate incomparable normalization bases and history windows."""
    return METHOD + ":" + _hash({"basis": _label(basis), "history_years": history_years})


def calculate_reviewed_factors(bundle, history_years=5):
    """Calculate dated, versioned factor observations and exact-input replay.

    All flow values must describe the whole consolidated fiscal interval,
    balances its end, amounts normalized to a consistent scale and currency.
    Upstream review must establish these facts; this pilot does not map tags.
    """
    if type(history_years) is not int or history_years not in (3, 5):
        raise ValueError("history window must explicitly be three or five years")
    bundle = json.loads(_json(bundle))
    selected = _periods(bundle)
    bundle["records"].sort(key=lambda row: row["revision"])
    manifest = {"method": METHOD, "history_years": history_years, "bundle": bundle}
    result = {"run_id": _hash(manifest), "manifest": manifest, "factors": {}, "missing": {}}
    output, missing = result["factors"], result["missing"]
    if not selected:
        missing.update({name: "no_eligible_annual_period" for name in FACTORS})
        return result
    year = max(selected)

    def get_window(length):
        rows, reason = _window(selected, year, length)
        return rows, [_values(row) for row in rows] if rows else None, reason

    def emit(name, value, rows, reason=None):
        if reason is not None:
            missing[name] = reason
            return
        if value is None:
            missing[name] = "missing_required_input"
            return
        # Derived evidence cannot be locally usable before every input and
        # the bundle attestation have been reviewed.
        ids = [row["revision"] for row in rows]
        revision = _hash({"method": METHOD, "factor": name, "issuer": bundle["issuer_id"],
                          "basis": bundle["basis"], "currency": bundle["currency"],
                          "history_years": history_years, "records": rows,
                          "bundle_reviewed_at": bundle["reviewed_at"],
                          "bundle_evidence": bundle["evidence"]})
        output[name] = {"value": _format(value), "revision": revision, "method": factor_method(bundle["basis"], history_years),
                        "period_end": rows[0]["period_end"],
                        "public_at": max((row["public_at"] for row in rows), key=_time),
                        "known_at": max([bundle["reviewed_at"]] + [row["reviewed_at"] for row in rows], key=_time),
                        "evidence": "derived:" + revision, "input_revisions": ids}

    def divide(name, numerator, denominator, rows, subtract=0):
        if numerator is None or denominator is None:
            emit(name, None, rows)
        elif denominator <= 0:
            emit(name, None, rows, "nonpositive_denominator")
        else:
            emit(name, numerator / denominator - subtract, rows)

    one, current, reason = get_window(1)
    if reason:
        missing.update({name: reason for name in FACTORS})
        return result
    c = current[0]
    for name, (num, den) in RATIOS.items():
        divide(name, c.get(num), c.get(den), one)
    divide("fcf_margin", c.get("free_cash_flow"), c.get("revenue"), one)

    two, pair, reason = get_window(2)
    if reason:
        missing.update({name: reason for name in (*GROWTH, "roic_estimate")})
    else:
        previous = pair[1]
        for name, field in GROWTH.items():
            divide(name, c.get(field), previous.get(field), two, subtract=1)
        fields = ("debt_current", "debt_noncurrent", "equity", "cash")
        if (any(k not in item for item in pair for k in fields)
                or any(k not in c for k in ("pretax_income", "tax_expense", "operating_income"))):
            emit("roic_estimate", None, two)
        else:
            capital = [item["debt_current"] + item["debt_noncurrent"] +
                       item["equity"] - item["cash"] for item in pair]
            pretax = c["pretax_income"]
            if pretax <= 0 or not 0 <= c["tax_expense"] / pretax <= Fraction(3, 5):
                emit("roic_estimate", None, two, "unsupported_effective_tax_rate")
            elif min(capital) <= 0:
                emit("roic_estimate", None, two, "nonpositive_invested_capital")
            else:
                nopat = c["operating_income"] * (1 - c["tax_expense"] / pretax)
                emit("roic_estimate", nopat / (sum(capital) / 2), two)

    rows, series, reason = get_window(history_years)
    if reason:
        missing.update({name: reason for name in ("fcf_consistency", "operating_margin_stability")})
    else:
        flows = [item.get("free_cash_flow") for item in series]
        if any(value is None for value in flows):
            emit("fcf_consistency", None, rows)
        else:
            emit("fcf_consistency", Fraction(sum(value > 0 for value in flows), history_years), rows)
        if any("operating_income" not in item or "revenue" not in item for item in series):
            emit("operating_margin_stability", None, rows)
        elif any(item["revenue"] <= 0 for item in series):
            emit("operating_margin_stability", None, rows, "nonpositive_denominator")
        else:
            margins = [item["operating_income"] / item["revenue"] for item in series]
            mean = sum(margins) / history_years
            variance = sum((value - mean) ** 2 for value in margins) / history_years
            with localcontext(Context(prec=60, rounding=ROUND_HALF_EVEN)):
                emit("operating_margin_stability", -_decimal(variance).sqrt(), rows)

    for years in (3, 5):
        name = f"revenue_cagr_{years}y"
        rows, series, reason = get_window(years + 1)
        if reason:
            emit(name, None, [], reason)
        elif any("revenue" not in item for item in series):
            emit(name, None, rows)
        elif any(item["revenue"] <= 0 for item in series):
            emit(name, None, rows, "nonpositive_revenue_history")
        else:
            with localcontext(Context(prec=60, rounding=ROUND_HALF_EVEN)) as ctx:
                ratio = _decimal(series[0]["revenue"] / series[-1]["revenue"])
                emit(name, ctx.power(ratio, Decimal(1) / years) - 1, rows)
    return result


def replay_annual_factors(run):
    manifest = run["manifest"]
    if manifest["method"] != METHOD or _hash(manifest) != run["run_id"]:
        raise ValueError("annual factor manifest integrity failure")
    rebuilt = calculate_reviewed_factors(manifest["bundle"], manifest["history_years"])
    if rebuilt != run:
        raise ValueError("annual factor replay mismatch")
    return rebuilt
