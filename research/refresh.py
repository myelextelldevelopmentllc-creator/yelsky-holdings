"""Rebuild a dated public snapshot; promote it only after coverage checks pass."""
from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
import tempfile
from contextlib import closing
from datetime import date, datetime, timezone
from pathlib import Path

from .bulk import import_bulk
from .database import connect, import_tickers, utcnow
from .listings import build_universe, download_directories
from .report import build_report
from .screening import run_screens
from .sec import SECClient, TICKERS_URL


def _promote(staging: Path, site: Path) -> None:
    previous = site.with_name(site.name + ".previous")
    if previous.exists():
        shutil.rmtree(previous)
    if site.exists():
        os.replace(site, previous)
    try:
        os.replace(staging, site)
    except OSError:
        if previous.exists():
            os.replace(previous, site)
        raise


def validate_site_assets(site: Path, max_bytes: int = 25 * 1024 * 1024) -> dict:
    """Reject an undeployable snapshot before replacing the last good local site."""
    largest = 0
    count = 0
    for path in site.rglob("*"):
        if not path.is_file():
            continue
        size = path.stat().st_size
        if size > max_bytes:
            raise ValueError(f"Asset {path.relative_to(site)} is {size} bytes; maximum is {max_bytes}. Keeping previous site")
        largest = max(largest, size)
        count += 1
    return {"file_count": count, "largest_file_bytes": largest, "max_file_bytes": max_bytes}


def build_contained_report(db, staging: Path, as_of: str) -> dict:
    """Build in a new empty root: legacy report readers resolve raw/ relative to output.

    Never copy optional provider caches into this root; no deletion or modification
    of source caches. Legacy standalone report functionality remains unchanged.
    """
    with tempfile.TemporaryDirectory(prefix=".sec-report-", dir=staging.parent) as folder:
        isolated = Path(folder) / "site"
        result = build_report(db, isolated / "index.html", as_of,
                              price_csv=None, external_data=True)
        os.replace(isolated, staging)
    # The temporary directory no longer exists; return accurate artifact paths.
    result["html"] = str(staging / "index.html")
    result["csv"] = str(staging / "index.csv")
    return result


def refresh(data_root: Path, contact: str, submissions_zip: Path, facts_zip: Path,
            *, as_of: str, config: Path = Path("config/screens.json"),
            site_dir: Path | None = None, nasdaq_file: Path | None = None,
            other_file: Path | None = None, offline: bool = False,
            min_candidates: int = 1000, min_facts_coverage: float = .5,
            max_directory_age_days: int = 7) -> dict:
    as_of = date.fromisoformat(as_of).isoformat()
    if as_of > datetime.now(timezone.utc).date().isoformat():
        raise ValueError("Decision date cannot be in the future")
    if (min_candidates < 1 or not 0 <= min_facts_coverage <= 1
            or max_directory_age_days < 0):
        raise ValueError("Invalid coverage or directory freshness thresholds")
    if bool(nasdaq_file) != bool(other_file):
        raise ValueError("Provide both local listing files or neither")
    if offline and not nasdaq_file:
        raise ValueError("Offline refresh requires both local listing files")
    data_root = Path(data_root)
    site_dir = Path(site_dir) if site_dir else data_root / "site"
    staging = site_dir.with_name(site_dir.name + ".building")
    site_dir.parent.mkdir(parents=True, exist_ok=True)
    cache = data_root / "raw" / "sec"
    client = SECClient(contact, cache)
    ticker_map, metadata = client.get_json(TICKERS_URL, max_age_seconds=0, offline=offline)
    if not nasdaq_file:
        nasdaq_file, other_file = download_directories(
            cache / "listings", contact, max_age_days=max_directory_age_days)
    with closing(connect(data_root / "research.sqlite3")) as db, db:
        import_tickers(db, ticker_map, metadata)
        universe = build_universe(db, nasdaq_file, other_file, data_root / "exports" / "universe.csv")
        for label in ("nasdaq_file_time", "other_file_time"):
            age = (datetime.now(timezone.utc) -
                   datetime.fromisoformat(universe[label]).astimezone(timezone.utc)).total_seconds() / 86400
            if age > max_directory_age_days or age < -1 / 24:
                raise ValueError(f"{label} is stale or dated in the future: {universe[label]}")
        if universe["candidate_common"] < min_candidates:
            raise ValueError("Candidate universe below the configured minimum; keeping previous site")
        bulk = import_bulk(db, submissions_zip, facts_zip, as_of=as_of,
                           progress=lambda n, total, cik: print(
                               f"SEC bulk {n}/{total} companies", file=sys.stderr, flush=True)
                           if n % 100 == 0 or n == total else None)
        covered = bulk["facts_with_rows"] / bulk["candidates"] if bulk["candidates"] else 0
        if covered < min_facts_coverage:
            raise ValueError(f"SEC fact coverage {covered:.1%} below {min_facts_coverage:.1%}; keeping previous site")
        if staging.exists():
            shutil.rmtree(staging)
        # P0 rights hold: public refresh must not fetch, import, read, reuse or
        # publish optional-provider data, even if credentials and prior caches exist.
        # The raw caches are retained for separately reviewed owner disposition.
        symbols = [r[0] for r in db.execute("SELECT ticker FROM listing_observations WHERE snapshot_id=? AND classification='candidate_common' GROUP BY ticker HAVING COUNT(*)=1", (universe['snapshot_id'],))]
        screens = run_screens(db, config, as_of, data_root / "exports" / "screens.csv", market_caps=None)
        report = build_contained_report(db, staging, as_of)
        report["provider_pilots"] = [
            {"source": "World Bank", "indicator": "US annual population",
             "status": "blocked", "refresh_status": "blocked",
             "refresh_reason": "optional provider release review pending"},
            {"source": "Federal Reserve Bank of New York",
             "indicator": "Global Supply Chain Pressure Index (GSCPI)",
             "status": "blocked", "refresh_status": "blocked",
             "refresh_reason": "optional provider release review pending"},
            {"source": "GLEIF", "indicator": "Global LEI entity identity candidates",
             "status": "blocked", "refresh_status": "blocked",
             "refresh_reason": "optional provider release review pending"},
        ]
        from .entities import migrate as migrate_entities
        from .relationship_graph import migrate as migrate_graph
        from .sec_relationship_seed import seed_inseego_manufacturers
        migrate_entities(db)
        migrate_graph(db)
        def issuer_entity(cik):
            row = db.execute("SELECT entity_id FROM entity_issuer_links WHERE cik=?", (cik,)).fetchone()
            return row[0] if row else None
        # SEC CIK lookups must not be inferred from names or ticker coincidences.
        # No verified canonical issuer IDs for these counterparties are recorded yet.
        counterparty_ids = {}
        graph_seed = seed_inseego_manufacturers(
            db, issuer_entity_id=issuer_entity("0001022652"),
            counterparty_entities=counterparty_ids)
        from .relationship_graph import has_edges
        graph_visible = has_edges(db)
        report["relationship_pilot"] = {
            "status": "available" if graph_visible else "pending_identity",
            "focal_company": "Inseego Corp.", "fiscal_period": "2025",
            "source_url": "https://www.sec.gov/Archives/edgar/data/1022652/000102265226000005/insg-20251231.htm",
            "relationships": graph_seed, "recorded_edges": sum(x.get("status") == "recorded" for x in graph_seed),
        }
        shutil.copyfile(Path(__file__).resolve().parent.parent / "docs" / "AI_USER_GUIDE.md",
                        staging / "AI_USER_GUIDE.md")
        shutil.copyfile(Path(__file__).resolve().parent.parent / "docs" / "PASSION_PROJECT_PLAYBOOK.md",
                        staging / "PASSION_PROJECT_PLAYBOOK.md")
        shutil.copyfile(Path(__file__).resolve().parent.parent / "docs" / "INVESTMENT_DECISION_TEMPLATE.md",
                        staging / "INVESTMENT_DECISION_TEMPLATE.md")
        shutil.copyfile(Path(__file__).resolve().parent.parent / "docs" / "SAMPLE_RESEARCH_CASE.md",
                        staging / "SAMPLE_RESEARCH_CASE.md")
        shutil.copyfile(Path(__file__).resolve().parent.parent / "docs" / "PROJECT_OVERVIEW.md",
                        staging / "PROJECT_OVERVIEW.md")
        if len(screens["runs"]) < 3 or any(report["score_method"][name] != "percentile"
                                               for name in ("quality", "growth", "value")):
            raise ValueError("The public report does not contain all saved strategy runs")
        if min_candidates >= 1000 and not (report["quality_screened"] or report["growth_screened"]):
            raise ValueError("No operating companies scored; keeping previous site")
        manifest = {"as_of": as_of, "generated_at_utc": utcnow(),
                    "build_commit": report.get("build_commit"),
                    "snapshot_id": universe["snapshot_id"],
                    "candidate_common": universe["candidate_common"],
                    "facts_with_rows": bulk["facts_with_rows"],
                    "facts_coverage_pct": round(covered * 100, 2),
                    "missing_or_failed_ciks": len(bulk["failures"]),
                    "nasdaq_file_time": universe["nasdaq_file_time"],
                    "other_file_time": universe["other_file_time"],
                    "submissions_zip_sha256": bulk["submissions_zip_sha256"],
                    "companyfacts_zip_sha256": bulk["companyfacts_zip_sha256"],
                    "release_policy": "sec_listings_only_v1",
                    "market_caps": {"status": "blocked", "fmp_status": "blocked",
                                    "fmp_available": 0, "sec_estimated": 0,
                                    "available": 0, "requested": len(symbols),
                                    "split_status": "blocked",
                                    "reason": "optional provider release review pending"},
                    "screen_runs": report["run_ids"], "market_prices": None,
                    "price_refresh": {"status": "blocked", "reason": "optional provider release review pending"},
                    "news_status": "blocked"}
        manifest["provider_pilots"] = report["provider_pilots"]
        manifest["relationship_pilot"] = report["relationship_pilot"]
        (staging / "refresh.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    validate_site_assets(staging)
    _promote(staging, site_dir)
    return {"site": str(site_dir), "manifest": manifest, "quality_screened": report["quality_screened"],
            "growth_screened": report["growth_screened"], "value_screened": report["value_screened"]}


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Build and validate the latest YELSKY HOLDINGS site snapshot")
    p.add_argument("--data-root", type=Path, default=Path("data"))
    p.add_argument("--contact", default=os.getenv("SEC_CONTACT"))
    p.add_argument("--submissions-zip", type=Path, required=True)
    p.add_argument("--facts-zip", type=Path, required=True)
    p.add_argument("--nasdaq-file", type=Path)
    p.add_argument("--other-file", type=Path)
    p.add_argument("--config", type=Path, default=Path("config/screens.json"))
    p.add_argument("--as-of", default=datetime.now(timezone.utc).date().isoformat())
    p.add_argument("--offline", action="store_true")
    p.add_argument("--min-candidates", type=int, default=1000)
    p.add_argument("--min-facts-coverage", type=float, default=.5)
    p.add_argument("--max-directory-age-days", type=int, default=7)
    args = p.parse_args(argv)
    try:
        result = refresh(args.data_root, args.contact, args.submissions_zip, args.facts_zip,
                         as_of=args.as_of, config=args.config, nasdaq_file=args.nasdaq_file,
                         other_file=args.other_file, offline=args.offline,
                         min_candidates=args.min_candidates, min_facts_coverage=args.min_facts_coverage,
                         max_directory_age_days=args.max_directory_age_days)
    except (OSError, ValueError, KeyError, RuntimeError, json.JSONDecodeError) as error:
        print(f"refresh failed: {error}", file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

