"""Transparent V1 screens. Thresholds are research heuristics, not forecasts."""
from __future__ import annotations

from datetime import date


def _scale(number: float, low: float, high: float) -> float:
    return round(100 * min(1, max(0, (number - low) / (high - low))), 1)


def _ratio(numerator, denominator):
    return numerator / denominator if numerator is not None and denominator is not None and denominator > 0 else None


def evaluate(metrics: dict, market_cap: float | None = None, price_date: str | None = None,
             as_of: str | None = None, sic: str = "") -> dict:
    current, prior = metrics["values"], metrics["prior"]
    results = {name: {"score": None, "reason": "insufficient_facts", "signals": {}}
               for name in ("quality", "growth", "value")}
    if not sic:
        for result in results.values():
            result["reason"] = "sic_not_loaded"
        return results
    if sic.startswith(("6", "49")):
        for result in results.values():
            result["reason"] = "specialized_accounting_requires_separate_model"
        return results
    if not metrics["period_end"]:
        return results
    revenue, op, fcf = (current.get(key) for key in ("revenue", "operating_income", "free_cash_flow"))
    margin = _ratio(op, revenue)
    cash_ratio = _ratio(current.get("operating_cash"), current.get("net_income"))
    leverage = _ratio(current.get("liabilities"), current.get("assets"))
    quality_signals = {"operating_margin": margin, "cash_conversion": cash_ratio,
                       "liabilities_to_assets": leverage, "free_cash_flow": fcf}
    results["quality"]["signals"] = quality_signals
    if margin is not None and fcf is not None and (cash_ratio is not None or leverage is not None):
        parts = [_scale(margin, 0, .25), 100 if fcf > 0 else 0]
        if cash_ratio is not None:
            parts.append(_scale(cash_ratio, 0, 1.5))
        if leverage is not None:
            parts.append(_scale(1 - leverage, 0, .75))
        results["quality"].update(score=round(sum(parts) / len(parts), 1), reason="screened")

    rev_growth = _ratio(revenue, prior.get("revenue"))
    cash_growth = _ratio(current.get("operating_cash"), prior.get("operating_cash"))
    income_growth = _ratio(op, prior.get("operating_income"))
    growth_signals = {"revenue_growth": rev_growth - 1 if rev_growth is not None else None,
                      "operating_cash_growth": cash_growth - 1 if cash_growth is not None else None,
                      "operating_income_growth": income_growth - 1 if income_growth is not None else None}
    results["growth"]["signals"] = growth_signals
    if rev_growth is not None and (cash_growth is not None or income_growth is not None):
        secondary = cash_growth if cash_growth is not None else income_growth
        results["growth"].update(score=round((3 * _scale(rev_growth - 1, -.1, .3) +
                                                2 * _scale(secondary - 1, -.2, .4)) / 5, 1), reason="screened")

    results["value"]["signals"] = {
        "free_cash_flow_yield": _ratio(fcf, market_cap),
        "earnings_yield": _ratio(current.get("net_income"), market_cap),
    }
    if market_cap is None:
        results["value"]["reason"] = "market_cap_required"
    elif market_cap <= 0:
        results["value"]["reason"] = "invalid_market_cap"
    elif as_of and price_date and date.fromisoformat(price_date) > date.fromisoformat(as_of):
        results["value"]["reason"] = "future_market_cap"
    elif as_of and price_date and (date.fromisoformat(as_of) - date.fromisoformat(price_date)).days > 30:
        results["value"]["reason"] = "stale_market_cap"
    elif fcf is not None and current.get("net_income") is not None:
        fcf_yield = fcf / market_cap
        earnings_yield = current["net_income"] / market_cap
        score = (_scale(fcf_yield, 0, .10) + _scale(earnings_yield, 0, .10)) / 2
        results["value"].update(score=round(score, 1), reason="screened")
    return results
