"""Render a verified SEC import in an isolated public report directory."""
from contextlib import closing
from datetime import datetime, timezone
import json
from pathlib import Path
import shutil

from .database import connect, utcnow
from .refresh import build_contained_report, validate_site_assets
from .screening import run_screens
from .sec_issuers import POLICY, verify_source_dates


def render(root, site):
    source = json.loads((root / "sources.json").read_text())
    cutoff = source["as_of"]
    if source["release_policy"] != POLICY or cutoff != datetime.now(timezone.utc).date().isoformat():
        raise ValueError("Require a current SEC input")
    verify_source_dates(cutoff, source["latest"]["filings"], source["latest"]["financial_facts"])
    if site.exists():
        raise ValueError("Build into an empty location")
    with closing(connect(root / "issuers.sqlite3")) as db:
        count, distinct, other = db.execute(
            """SELECT count(*),count(DISTINCT cik),sum(classification!='sec_issuer' OR snapshot_id!=?)
            FROM listing_observations""", (source["snapshot_id"],)).fetchone()
        if count != source["symbols"] or distinct != source["sec_issuers"] or distinct < 3000 or other:
            raise ValueError("Issuer input does not match the manifest")
        run_screens(db, Path("config/screens.json"), cutoff, root / "scores.csv", market_caps=None)
        result = build_contained_report(db, site, cutoff)
    if (result["candidates"] != count or not result["build_commit"]
            or min(result["quality_screened"], result["growth_screened"]) < 100
            or result["value_screened"] or result["news_status"] == "available"):
        raise ValueError("Invalid screen coverage or unapproved market feed")
    for name in ("PROJECT_OVERVIEW", "SAMPLE_RESEARCH_CASE", "PASSION_PROJECT_PLAYBOOK",
                 "AI_USER_GUIDE", "INVESTMENT_DECISION_TEMPLATE"):
        shutil.copyfile(Path("docs") / (name + ".md"), site / (name + ".md"))
    for name in ("openfigi-review.html", "openfigi-review.js", "design.css"):
        shutil.copyfile(Path("research") / name, site / name)
    shutil.copyfile("docs/blueprint/examples/lucid-relationship-candidates.json",
                    site / "relationship-candidates.json")
    page = site / "index.html"
    page.write_text(page.read_text().replace("../docs/blueprint/examples/lucid-relationship-candidates.json",
                                             "relationship-candidates.json"))
    (site / "_headers").write_text("""/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-src https://mobility.portal.geops.io https://yelsky-connected.myel-extelldevelopmentllc.workers.dev; connect-src 'self' https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev wss://ws.finnhub.io https://finnhub.io/api/v1/ https://yelsky-connected.myel-extelldevelopmentllc.workers.dev; frame-ancestors 'none'; base-uri 'none'; form-action 'none'
  Cache-Control: no-cache
""")
    anchors = set()
    for chunk in (site / "index-data").glob("*.json"):
        for row in json.loads(chunk.read_text())["rows"]:
            if any(row[k] is not None for k in ("market_price", "market_cap_usd", "fmp_research",
                                                 "published_price_history", "market_cap_provenance")):
                raise ValueError("Unexpected market data")
            if (row["ticker"] in ("MSFT", "AAPL", "NVDA") and row["metrics"].get("revenue")
                    and row["reported_shares"] and row["quarterly_filing"]["status"] == "available"):
                anchors.add(row["ticker"])
                print(row["ticker"], row["period_end"], row["metrics"]["revenue"], row["reported_shares"])
    if len(anchors) != 3:
        raise ValueError("Missing required financial or share evidence")
    manifest = {**source, "generated_at_utc": utcnow(), "screen_runs": result["run_ids"],
                "screened_counts": result["screened_counts"], "build_commit": result["build_commit"],
                "market_prices": None, "news_status": "unavailable"}
    # The World Bank step seals the complete tree before staging.
    assets = validate_site_assets(site)
    (site / "refresh.json").write_text(json.dumps(manifest, indent=2))
    if assets["file_count"] > 20000:
        raise ValueError("Too many static assets")
    print(json.dumps(manifest), assets)


if __name__ == "__main__":
    render(Path("data/sec-build"), Path("data/site"))
