"""Build a portable, local HTML research dashboard and a machine-readable CSV."""
from __future__ import annotations

import csv
import json
from datetime import date
from pathlib import Path

from .metrics import annual_metrics
from .strategies import evaluate


def read_prices(path: Path | None, as_of: str) -> dict[str, tuple[float, str]]:
    if path is None:
        return {}
    prices = {}
    with path.open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        if not reader.fieldnames or not {"ticker", "as_of", "market_cap_usd"} <= set(reader.fieldnames):
            raise ValueError("Price CSV requires ticker,as_of,market_cap_usd columns")
        for row in reader:
            ticker = row["ticker"].strip().upper()
            stamp = date.fromisoformat(row["as_of"])
            cap = float(row["market_cap_usd"])
            if not ticker or not 0 < cap < float("inf"):
                raise ValueError("Price CSV contains an invalid ticker or market cap")
            if stamp > date.fromisoformat(as_of):
                continue
            if ticker not in prices or stamp.isoformat() > prices[ticker][1]:
                prices[ticker] = cap, stamp.isoformat()
    return prices


def build_report(db, output: Path, as_of: str, price_csv: Path | None = None,
                 sic_prefix: str | None = None) -> dict:
    as_of = date.fromisoformat(as_of).isoformat()
    if sic_prefix and (not sic_prefix.isdigit() or len(sic_prefix) > 4):
        raise ValueError("SIC prefix must have 1-4 digits")
    snapshot = db.execute("SELECT * FROM listing_snapshots ORDER BY created_at DESC,snapshot_id DESC LIMIT 1").fetchone()
    if not snapshot:
        raise ValueError("Run sync-tickers and build-universe before research-report")
    prices = read_prices(price_csv, as_of)
    query = ("SELECT l.ticker,l.exchange,l.security_name,l.cik,i.sic "
             "FROM listing_observations l JOIN issuers i ON i.cik=l.cik "
             "WHERE l.snapshot_id=? AND l.classification='candidate_common'")
    params = [snapshot["snapshot_id"]]
    if sic_prefix:
        query += " AND i.sic LIKE ?"
        params.append(sic_prefix + "%")
    query += " ORDER BY l.ticker,l.exchange"
    rows = db.execute(query, params).fetchall()
    # Prefer the latest reproducible percentile run for each lens at this exact
    # cutoff and listing snapshot. Old V1 heuristics remain visible if no run exists.
    saved = {}
    run_ids = {}
    for name in ("quality", "growth", "value"):
        run = db.execute("SELECT run_id FROM screen_runs WHERE strategy=? AND as_of=? "
                         "AND snapshot_id=? ORDER BY created_at DESC,run_id DESC LIMIT 1",
                         (name, as_of, snapshot["snapshot_id"])).fetchone()
        if run:
            run_ids[name] = run["run_id"]
            saved[name] = {(r["ticker"], r["exchange"]): r for r in db.execute(
                "SELECT s.ticker,s.exchange,r.score,r.rank,r.exclusion_reason,"
                "r.peer_cohort,r.components_json FROM screen_results r "
                "JOIN securities s ON s.security_id=r.security_id WHERE r.run_id=?", (run["run_id"],))}
    cache = {}
    results = []
    for listing in rows:
        cik = listing["cik"]
        if cik not in cache:
            cache[cik] = annual_metrics(db, cik, as_of)
        metrics = cache[cik]
        cap, cap_date = prices.get(listing["ticker"], (None, None))
        screens = evaluate(metrics, cap, cap_date, as_of, listing["sic"] or "")
        for name, recorded in saved.items():
            outcome = recorded.get((listing["ticker"], listing["exchange"]))
            if outcome is None:
                continue
            screens[name].update({"score": outcome["score"],
                                  "reason": outcome["exclusion_reason"] or "screened",
                                  "rank": outcome["rank"], "peer_cohort": outcome["peer_cohort"],
                                  "components": json.loads(outcome["components_json"]),
                                  "run_id": run_ids[name]})
        results.append({"ticker": listing["ticker"], "name": listing["security_name"],
                        "exchange": listing["exchange"], "cik": cik, "sic": listing["sic"] or "",
                        "period_end": metrics["period_end"], "prior_end": metrics["prior_end"],
                        "metrics": metrics["values"], "missing": metrics["missing"],
                        "evidence": metrics["evidence"], "market_cap_usd": cap,
                        "market_cap_date": cap_date, "screens": screens})
    output.parent.mkdir(parents=True, exist_ok=True)
    data = {"as_of": as_of, "snapshot_id": snapshot["snapshot_id"],
            "nasdaq_file_time": snapshot["nasdaq_file_time"],
            "other_file_time": snapshot["other_file_time"], "price_source": str(price_csv) if price_csv else None,
            "score_method": {name: ("percentile" if name in saved else "v1_heuristic")
                             for name in ("quality", "growth", "value")},
            "run_ids": run_ids, "rows": results}
    template = (Path(__file__).parent / "dashboard.html").read_text(encoding="utf-8")
    payload = json.dumps(data, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    output.write_text(template.replace("/*REPORT_DATA*/null", payload), encoding="utf-8")
    csv_path = output.with_suffix(".csv")
    with csv_path.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["ticker", "issuer_name", "exchange", "cik", "sic", "fiscal_period_end",
                         "revenue_usd", "free_cash_flow_usd", "market_cap_usd", "market_cap_date",
                         "quality_score", "quality_reason", "growth_score", "growth_reason",
                         "value_score", "value_reason"])
        for row in results:
            safe_name = row["name"]
            if safe_name.lstrip().startswith(("=", "+", "-", "@")):
                safe_name = "'" + safe_name
            writer.writerow([row["ticker"], safe_name, row["exchange"], row["cik"], row["sic"],
                             row["period_end"], row["metrics"].get("revenue"),
                             row["metrics"].get("free_cash_flow"), row["market_cap_usd"],
                             row["market_cap_date"], *[
                                 item for name in ("quality", "growth", "value")
                                 for item in (row["screens"][name]["score"], row["screens"][name]["reason"])
                             ]])
    return {"html": str(output), "csv": str(csv_path), "as_of": as_of,
            "score_method": data["score_method"], "run_ids": run_ids,
            "candidates": len(results), "quality_screened": sum(r["screens"]["quality"]["score"] is not None for r in results),
            "growth_screened": sum(r["screens"]["growth"]["score"] is not None for r in results),
            "value_screened": sum(r["screens"]["value"]["score"] is not None for r in results)}
