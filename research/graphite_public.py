"""Render a verified SEC import in an isolated public report directory."""
from base64 import b64encode
from contextlib import closing
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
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
    publish_pages(site)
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
    (site / "refresh.json").write_text(json.dumps(manifest, indent=2))
    assets = validate_site_assets(site)
    if assets["file_count"] > 20000:
        raise ValueError("Too many static assets")
    print(json.dumps(manifest), assets)


def _integrity(content: bytes) -> str:
    return "sha256-" + b64encode(sha256(content).digest()).decode("ascii")


def _report_script(html: str, sources: Path) -> str:
    """Only serialized report data may differ from the checked-in JavaScript."""
    if re.findall(r"</?script\b[^>]*>", html, re.I) != ["<script>", "</script>"]:
        raise ValueError("Expected exactly one inline dashboard script")
    script = html.split("<script>", 1)[1].split("</script>", 1)[0]
    template = (sources / "dashboard.html").read_text(encoding="utf-8")
    inline = template.split("<script>", 1)[1].split("</script>", 1)[0]
    prefix, body = inline.split("/*REPORT_DATA*/null")
    if not script.startswith(prefix):
        raise ValueError("Unexpected dashboard script prefix")
    data, end = json.JSONDecoder().raw_decode(script, len(prefix))
    if not isinstance(data, dict) or not data.get("row_chunks") or "<" in script[:end]:
        raise ValueError("Expected escaped external report data")

    def module(match):
        name = match[1].lower()
        if name != "graphite":
            return (sources / (name + ".js")).read_text(encoding="utf-8")
        # Review additions to the report.py bundle before extending this allowlist.
        bundle = ("graphite_plots", "graphite", "connected", "vault", "uk_screen", "uk_trade",
                  "indicators", "economic_accounts", "release_analysis", "nass_yields")
        code = "\n".join((sources / (part + ".js")).read_text(encoding="utf-8") for part in bundle)
        return code.replace("/*ATLAS_DATA*/null", (sources / "atlas_data.json").read_text(encoding="utf-8"))

    if script[end:] != re.sub(r"/\*([A-Z_]+)_CODE\*/", module, body):
        raise ValueError("Unexpected executable dashboard content")
    return script


def publish_pages(site: Path) -> None:
    """Bind both public pages to their final scripts with CSP and subresource integrity."""
    sources = Path(__file__).parent
    page = site / "index.html"
    html = page.read_text(encoding="utf-8")
    script = _report_script(html, sources)
    old = "../docs/blueprint/examples/lucid-relationship-candidates.json"
    new = "relationship-candidates.json"
    dashboard_hash = _integrity(script.replace(old, new).encode("utf-8"))
    review = (sources / "openfigi-review.html").read_text(encoding="utf-8")
    tag = '<script src="openfigi-review.js" defer>'
    if re.findall(r"</?script\b[^>]*>", review, re.I) != [tag, "</script>"] or tag + "</script>" not in review:
        raise ValueError("Unexpected OpenFIGI script")
    for name in ("openfigi-review.js", "design.css"):
        shutil.copyfile(sources / name, site / name)
    review_hash = _integrity((site / "openfigi-review.js").read_bytes())
    (site / "openfigi-review.html").write_text(
        review.replace(tag, tag[:-1] + f' integrity="{review_hash}">'), encoding="utf-8")
    shutil.copyfile("docs/blueprint/examples/lucid-relationship-candidates.json",
                    site / "relationship-candidates.json")
    page.write_text(html.replace(old, new), encoding="utf-8")
    (site / "_headers").write_text(f"""/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Content-Security-Policy: default-src 'self'; script-src '{dashboard_hash}' '{review_hash}'; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-src https://mobility.portal.geops.io https://yelsky-connected.myel-extelldevelopmentllc.workers.dev; connect-src 'self' https://yelsky-quotes.myel-extelldevelopmentllc.workers.dev wss://ws.finnhub.io https://finnhub.io/api/v1/ https://yelsky-connected.myel-extelldevelopmentllc.workers.dev; frame-ancestors 'none'; base-uri 'none'; form-action 'none'
  Cache-Control: no-cache
""", encoding="utf-8")


if __name__ == "__main__":
    render(Path("data/sec-build"), Path("data/site"))
