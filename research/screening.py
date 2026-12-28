"""Versioned cross-sectional screens with inspectable factor percentiles."""
from __future__ import annotations

import csv
import json
import math
import statistics
import uuid
from collections import defaultdict
from datetime import date, timedelta
from decimal import Context, ROUND_HALF_UP
from fractions import Fraction
from pathlib import Path

from .database import sync_securities, utcnow
from .metrics import annual_metrics
from .report import _sec_annual_view, _sec_issuer_snapshot, read_prices

FACTORS = {
    "roic_estimate": "higher", "fcf_consistency": "higher", "operating_margin_stability": "higher",
    "liabilities_to_assets": "lower", "cash_conversion": "higher", "operating_margin": "higher",
    "gross_margin": "higher", "net_margin": "higher", "return_on_assets": "higher",
    "revenue_growth_1y": "higher", "revenue_cagr_3y": "higher", "revenue_cagr_5y": "higher",
    "operating_cash_growth": "higher", "fcf_growth_1y": "higher", "fcf_margin": "higher",
    "capex_intensity": "lower", "asset_turnover": "higher", "cash_to_assets": "higher",
    "earnings_yield": "higher", "fcf_yield": "higher",
    "ebitda_yield": "higher",
    "event_recency": "higher",
}
EVENT_FORMS = {
    "8-K", "8-K/A", "SC 13D", "SC 13D/A", "S-4", "S-4/A",
    "DEFM14A", "DEFM14A/A", "13E-3", "13E-3/A", "425",
}


def recent_event_filings(db, cik: str, as_of: str, window_days: int = 90) -> list[dict]:
    cutoff = date.fromisoformat(as_of) - timedelta(days=1)
    earliest = cutoff - timedelta(days=window_days - 1)
    placeholders = ",".join("?" for _ in EVENT_FORMS)
    rows = db.execute(
        "SELECT form,filing_date,accession,primary_document FROM filings "
        f"WHERE cik=? AND form IN ({placeholders}) AND filing_date BETWEEN ? AND ? "
        "ORDER BY filing_date DESC,accession DESC LIMIT 10",
        [cik, *sorted(EVENT_FORMS), earliest.isoformat(), cutoff.isoformat()],
    ).fetchall()
    return [dict(row) for row in rows]


def _div(a, b, positive=True):
    if a is None or b is None or (positive and b <= 0) or b == 0:
        return None
    value = a / b
    return value if math.isfinite(value) else None


def classify_business(sic: str, name: str, revenue: float | None) -> str:
    name = name.lower()
    if sic.startswith(("60", "61", "62")):
        return "bank_or_broker"
    if sic.startswith(("63", "64")):
        return "insurer"
    if sic == "6798" or "real estate investment trust" in name or " reit" in name:
        return "reit"
    if sic.startswith(("2834", "2836")) and (revenue is None or revenue <= 0):
        return "pre_revenue_biotech"
    if sic.startswith("49"):
        return "utility"
    return "operating" if sic else "unknown_industry"


def calculate_factors(metrics: dict, market_cap: float | None = None) -> dict[str, float]:
    current, prior = metrics["values"], metrics["prior"]
    history = metrics.get("history", [])
    get = current.get
    revenue = get("revenue")
    f = {
        "operating_margin": _div(get("operating_income"), revenue),
        "gross_margin": _div(get("gross_profit"), revenue),
        "net_margin": _div(get("net_income"), revenue),
        "fcf_margin": _div(get("free_cash_flow"), revenue),
        "liabilities_to_assets": _div(get("liabilities"), get("assets")),
        "cash_conversion": _div(get("operating_cash"), get("net_income")),
        "return_on_assets": _div(get("net_income"), get("assets")),
        "asset_turnover": _div(revenue, get("assets")),
        "cash_to_assets": _div(get("cash"), get("assets")),
        "capex_intensity": _div(get("capex"), revenue),
        "revenue_growth_1y": None, "operating_cash_growth": None, "fcf_growth_1y": None,
        "revenue_cagr_3y": None, "revenue_cagr_5y": None,
        "fcf_consistency": None, "operating_margin_stability": None,
        "roic_estimate": None,
        "earnings_yield": _div(get("net_income"), market_cap),
        "fcf_yield": _div(get("free_cash_flow"), market_cap),
        "ebitda_yield": None,
    }
    for metric, factor in (("revenue", "revenue_growth_1y"),
                           ("operating_cash", "operating_cash_growth"),
                           ("free_cash_flow", "fcf_growth_1y")):
        ratio = _div(get(metric), prior.get(metric))
        f[factor] = ratio - 1 if ratio is not None else None
    debt_current, debt_noncurrent, cash = (get("debt_current"), get("debt_noncurrent"), get("cash"))
    depreciation = get("depreciation_amortization")
    if (market_cap is not None and market_cap > 0 and
            all(value is not None for value in (debt_current, debt_noncurrent, cash, depreciation,
                                                 get("operating_income")))):
        enterprise_value = market_cap + debt_current + debt_noncurrent - cash
        if enterprise_value > 0:
            f["ebitda_yield"] = (get("operating_income") + depreciation) / enterprise_value
    for years in (3, 5):
        if len(history) > years:
            older = history[years]["values"].get("revenue")
            if revenue is not None and older and revenue > 0 and older > 0:
                elapsed = (date.fromisoformat(history[0]["period_end"]) -
                           date.fromisoformat(history[years]["period_end"])).days / 365.25
                if years - .3 <= elapsed <= years + .3:
                    f[f"revenue_cagr_{years}y"] = (revenue / older) ** (1 / elapsed) - 1
    fcfs = [item["values"].get("free_cash_flow") for item in history[:5]]
    if len(fcfs) >= 3 and all(x is not None for x in fcfs):
        f["fcf_consistency"] = sum(x > 0 for x in fcfs) / len(fcfs)
    margins = [_div(item["values"].get("operating_income"), item["values"].get("revenue"))
               for item in history[:5]]
    if len(margins) >= 3 and all(x is not None for x in margins):
        # Negative volatility is oriented as "higher is better".
        f["operating_margin_stability"] = -statistics.pstdev(margins)
    pretax, tax = get("pretax_income"), get("tax_expense")
    if pretax is not None and pretax > 0 and tax is not None and get("operating_income") is not None:
        tax_rate = tax / pretax
        if 0 <= tax_rate <= .6:
            def capital(item):
                if any(item.get(k) is None for k in ("debt_current", "debt_noncurrent", "equity", "cash")):
                    return None
                return item["debt_current"] + item["debt_noncurrent"] + item["equity"] - item["cash"]
            current_cap, prior_cap = capital(current), capital(prior)
            invested = (current_cap + prior_cap) / 2 if current_cap is not None and prior_cap is not None else current_cap
            f["roic_estimate"] = _div(get("operating_income") * (1 - tax_rate), invested)
    return {key: float(value) for key, value in f.items() if value is not None and math.isfinite(value)}


def load_config(path: Path) -> dict:
    config = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(config, dict) or not isinstance(config.get("strategies"), dict):
        raise ValueError("Screen config needs a strategies object")
    if not isinstance(config.get("min_peers"), int) or config["min_peers"] < 5:
        raise ValueError("min_peers must be an integer of at least 5")
    if not config["strategies"]:
        raise ValueError("Configure at least one strategy")
    unavailable = config.get("unavailable_strategies", {})
    if not isinstance(unavailable, dict) or any(
        not isinstance(name, str) or not name or not isinstance(reason, str) or not reason
        for name, reason in unavailable.items()
    ):
        raise ValueError("unavailable_strategies must map strategy names to reasons")
    if set(unavailable) & set(config["strategies"]):
        raise ValueError("A strategy cannot be both available and unavailable")
    for name, spec in config["strategies"].items():
        weights = spec.get("weights") if isinstance(spec, dict) else None
        coverage = spec.get("min_weight_coverage") if isinstance(spec, dict) else None
        scope = spec.get("scope", "operating") if isinstance(spec, dict) else None
        if (not isinstance(name, str) or not name or not isinstance(weights, dict) or not weights
                or not isinstance(scope, str) or scope not in {"operating", "all"}
                or not isinstance(spec.get("description", ""), str)
                or any(k not in FACTORS or not isinstance(v, (int, float)) or isinstance(v, bool)
                       or not math.isfinite(v) or v <= 0 for k, v in weights.items())
                or abs(sum(weights.values()) - 1) > 1e-8
                or not isinstance(coverage, (int, float)) or isinstance(coverage, bool)
                or not 0 < coverage <= 1):
            raise ValueError(f"Invalid strategy configuration: {name}")
    return config


def _percentile(value: float, peers: list[float], direction: str) -> float:
    less = sum(x < value for x in peers)
    equal = sum(x == value for x in peers)
    result = 100 * (less + equal / 2) / len(peers)
    return round(result if direction == "higher" else 100 - result, 2)


def _relative_weights(weights):
    # Match workbench.js weightedScenario: Number.toPrecision(15) rounds
    # positive binary doubles to 15 significant digits, ties upward.
    context = Context(prec=15, rounding=ROUND_HALF_UP)
    exact = {k: Fraction(context.create_decimal_from_float(float(v))) for k, v in weights.items()}
    total = sum(exact.values())
    return {k: v / total for k, v in exact.items()}


def _weighted_score(components, relative, minimum):
    """Round once, using the saved decimal percentiles. Omitted factors stay absent."""
    covered = sum(relative[k] for k in components)
    if not covered or covered + Fraction(1, 100000000) < Fraction(str(minimum)):
        return None
    points = sum(relative[k] * Fraction(str(item["percentile"])) for k, item in components.items())
    return math.floor(100 * points / covered + Fraction(1, 2)) / 100


def run_screens(db, config_path: Path, as_of: str, output: Path,
                market_caps: Path | None = None, strategy: str | None = None) -> dict:
    as_of = date.fromisoformat(as_of).isoformat()
    config = load_config(config_path)
    selected = [strategy] if strategy else list(config["strategies"])
    if any(s not in config["strategies"] for s in selected):
        raise ValueError("Unknown strategy; choose from " + ", ".join(config["strategies"]))
    snapshot = db.execute("SELECT snapshot_id FROM listing_snapshots "
                          "ORDER BY created_at DESC,snapshot_id DESC LIMIT 1").fetchone()
    if not snapshot:
        raise ValueError("Run build-universe first")
    snapshot_id = snapshot[0]
    sync_securities(db, snapshot_id)
    prices = read_prices(market_caps, as_of)
    listings = db.execute("SELECT s.security_id,s.ticker,s.exchange,s.cik,i.sic,l.security_name "
                          "FROM securities s JOIN issuers i ON i.cik=s.cik "
                          "JOIN listing_observations l ON l.snapshot_id=s.last_seen_snapshot_id "
                          "AND l.ticker=s.ticker AND l.exchange=s.exchange "
                          "WHERE s.last_seen_snapshot_id=? AND s.classification IN ('candidate_common','sec_issuer') "
                          "ORDER BY s.ticker,s.exchange", (snapshot_id,)).fetchall()
    issuer_mode = _sec_issuer_snapshot(db, snapshot_id)
    ticker_counts = defaultdict(int)
    for listing in listings:
        ticker_counts[listing["ticker"]] += 1
    metric_cache, event_cache = {}, {}
    candidates = []
    for row in listings:
        cik = row["cik"]
        if cik not in metric_cache:
            metric = annual_metrics(db, cik, as_of)
            if issuer_mode:
                metric_cache[cik] = _sec_annual_view(db, cik, as_of, metric, {})
            else:
                metric_cache[cik] = metric, {}, set()
            event_cache[cik] = recent_event_filings(db, cik, as_of)
        metric, _, omit = metric_cache[cik]
        cap, cap_date = (prices.get(row["ticker"], (None, None))
                         if ticker_counts[row["ticker"]] == 1 else (None, None))
        if cap_date and (date.fromisoformat(as_of) - date.fromisoformat(cap_date)).days > 30:
            cap = None
        # Filter before constructing the peer distribution, not just at export.
        factors = calculate_factors(metric, cap)
        for factor in omit:
            factors.pop(factor, None)
        candidates.append({"security_id": row["security_id"], "ticker": row["ticker"],
                           "cik": cik, "sic": row["sic"] or "", "period_end": metric["period_end"],
                           "category": classify_business(row["sic"] or "", row["security_name"],
                                                         metric["values"].get("revenue")),
                           "event_evidence": event_cache[cik],
                           "factors": factors})
    output.parent.mkdir(parents=True, exist_ok=True)
    summaries = []
    for name in selected:
        spec = config["strategies"][name]
        weights = spec["weights"]
        relative = _relative_weights(weights)
        all_categories = spec.get("scope", "operating") == "all"
        if all_categories:
            eligible = [row for row in candidates if row["event_evidence"]]
        else:
            eligible = [row for row in candidates if row["category"] == "operating" and row["sic"]
                        and row["period_end"] and
                        0 <= (date.fromisoformat(as_of) - date.fromisoformat(row["period_end"])).days <= 540]
        by_group = defaultdict(list)
        for row in eligible:
            by_group[row["sic"][:2]].append(row)
        result_rows = []
        for row in candidates:
            reason = None
            if all_categories:
                if not row["event_evidence"]:
                    reason = "no_recent_catalyst_filing"
            elif row["category"] != "operating":
                reason = row["category"]
            elif not row["period_end"]:
                reason = "annual_facts_missing"
            elif (date.fromisoformat(as_of) - date.fromisoformat(row["period_end"])).days > 540:
                reason = "stale_financials"
            cohort = by_group[row["sic"][:2]]
            cohort_name = "sic_" + row["sic"][:2]
            if len(cohort) < config["min_peers"]:
                cohort, cohort_name = eligible, "all_issuers" if all_categories else "all_operating"
            components = {}
            factors = dict(row["factors"])
            if all_categories and row["event_evidence"]:
                latest = date.fromisoformat(row["event_evidence"][0]["filing_date"])
                age = (date.fromisoformat(as_of) - latest).days
                factors["event_recency"] = max(0.0, (90 - age) / 90)
            for factor, weight in weights.items():
                if factor not in factors:
                    continue
                peer_factors = []
                for peer in cohort:
                    peer_value = peer["factors"].get(factor)
                    if factor == "event_recency" and peer["event_evidence"]:
                        latest = date.fromisoformat(peer["event_evidence"][0]["filing_date"])
                        peer_age = (date.fromisoformat(as_of) - latest).days
                        peer_value = max(0.0, (90 - peer_age) / 90)
                    if peer_value is not None:
                        peer_factors.append(peer_value)
                peers = peer_factors
                if len(peers) < config["min_peers"]:
                    continue
                components[factor] = {"value": factors[factor], "percentile":
                                      _percentile(factors[factor], peers, FACTORS[factor]),
                                      "weight": weight, "peers": len(peers)}
            covered = sum(item["weight"] for item in components.values())
            score = None if reason else _weighted_score(components, relative, spec["min_weight_coverage"])
            if not reason and score is None:
                reason = "insufficient_factor_coverage"
            result_rows.append(dict(row, factors=factors, score=score, reason=reason,
                                    cohort=cohort_name, components=components, available_weight=round(covered, 4)))
        ranked = sorted((r for r in result_rows if r["score"] is not None),
                        key=lambda r: (-r["score"], r["ticker"], r["security_id"]))
        ranks = {r["security_id"]: n for n, r in enumerate(ranked, 1)}
        run_id = uuid.uuid4().hex
        with db:
            db.execute("INSERT INTO screen_runs VALUES(?,?,?,?,?,?,?,?)",
                       (run_id, name, as_of, snapshot_id,
                        json.dumps({"strategy": dict(spec, score_version="weighted-percentiles-half-up-v1"),
                                    "unavailable_strategies":
                                    config.get("unavailable_strategies", {}),
                                    "min_peers": config["min_peers"],
                                    "factor_version": ("annual-us-gaap-v3-filing-recency-v1" if issuer_mode
                                                       else "annual-us-gaap-v2-filing-recency-v1"),
                                    "missing_policy": "renormalize_observed_weights_after_coverage"},
                                   sort_keys=True),
                        utcnow(), len(result_rows), len(ranked)))
            db.executemany("INSERT INTO factor_values VALUES(?,?,?,?,?)",
                           [(run_id, r["security_id"], factor, value,
                             r["event_evidence"][0]["filing_date"]
                             if factor == "event_recency" and r["event_evidence"] else r["period_end"])
                            for r in result_rows for factor, value in r["factors"].items()])
            db.executemany("INSERT INTO screen_results VALUES(?,?,?,?,?,?,?)",
                           [(run_id, r["security_id"], r["score"], ranks.get(r["security_id"]),
                             r["reason"], r["cohort"], json.dumps(r["components"], sort_keys=True))
                            for r in result_rows])
        csv_path = output.with_name(output.stem + "_" + name + ".csv")
        with csv_path.open("w", newline="", encoding="utf-8") as file:
            writer = csv.writer(file)
            writer.writerow(["run_id", "as_of", "snapshot_id", "strategy", "rank", "ticker", "cik",
                             "category", "score", "reason", "peer_cohort", "available_weight", "components_json"])
            for r in sorted(result_rows, key=lambda r: (r["score"] is None, ranks.get(r["security_id"], 10**9), r["ticker"])):
                writer.writerow([run_id, as_of, snapshot_id, name, ranks.get(r["security_id"]),
                                 r["ticker"], r["cik"], r["category"], r["score"], r["reason"],
                                 r["cohort"], r["available_weight"], json.dumps(r["components"], sort_keys=True)])
        summaries.append({"strategy": name, "run_id": run_id, "candidates": len(result_rows),
                          "scored": len(ranked), "output": str(csv_path)})
    return {"snapshot_id": snapshot_id, "as_of": as_of, "runs": summaries}
