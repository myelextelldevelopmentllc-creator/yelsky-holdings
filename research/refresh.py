"""Rebuild a dated public snapshot; promote it only after coverage checks pass."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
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


_ISSUER_FILES = frozenset({
    "_headers", "index.html", "index.csv", "design.css", "filing-index.json",
    "market-evidence.json", "relationship-candidates.json", "world-indicators.json",
    "openfigi-review.html", "openfigi-review.js", "AI_USER_GUIDE.md",
    "INVESTMENT_DECISION_TEMPLATE.md", "PASSION_PROJECT_PLAYBOOK.md",
    "PROJECT_OVERVIEW.md", "SAMPLE_RESEARCH_CASE.md",
})


def _inventory(site, max_bytes, *, issuer_only=False):
    """Digest sorted relative names and file bytes, excluding the manifest itself."""
    if site.is_symlink() or not site.is_dir():
        raise ValueError("Invalid publication directory")
    digest = hashlib.sha256()
    largest = count = 0
    for path in sorted(site.rglob("*")):
        if path.is_symlink() or not (path.is_file() or path.is_dir()):
            raise ValueError("Only regular files and directories may be published")
        if path.is_dir():
            continue
        size = path.stat().st_size
        if size > max_bytes:
            raise ValueError(f"Asset {path.relative_to(site)} is {size} bytes; maximum is {max_bytes}. Keeping previous site")
        largest = max(largest, size)
        count += 1
        if path != site / "refresh.json":
            name = path.relative_to(site).as_posix()
            if issuer_only and name not in _ISSUER_FILES and not re.fullmatch(
                    r"(?:index-data/chunk-[0-9]{4,5}|index-financials/[0-9]{10})\.json", name):
                raise ValueError("Unexpected file in SEC-only publication")
            digest.update(name.encode("utf-8") + b"\0")
            with path.open("rb") as stream:
                digest.update(hashlib.file_digest(stream, "sha256").digest())
    return digest.hexdigest(), {"file_count": count, "largest_file_bytes": largest, "max_file_bytes": max_bytes}


def seal_publication(site: Path) -> None:
    """Bind the final static tree after World Bank enrichment, before staging."""
    digest, sizes = _inventory(site, 25 * 1024 * 1024, issuer_only=True)
    path = site / "refresh.json"
    manifest = json.loads(path.read_text(encoding="utf-8"))
    required = ("index.html", "index.csv", "_headers", "world-indicators.json")
    if (manifest.get("release_policy") != "sec_issuers_v1" or "assets_sha256" in manifest
            or sizes["file_count"] > 20000 or not all((site / name).is_file() for name in required)):
        raise ValueError("Expected a newly built SEC publication with its final assets")
    manifest["assets_sha256"] = digest
    stream = tempfile.NamedTemporaryFile("w", dir=site.parent, encoding="utf-8", delete=False)
    staging = Path(stream.name)
    try:
        with stream:
            json.dump(manifest, stream, allow_nan=False, indent=2)
        staging.replace(path)
    finally:
        staging.unlink(missing_ok=True)


def validate_site_assets(site: Path, max_bytes: int = 25 * 1024 * 1024) -> dict:
    """Check both upload limits and SEC artifact parity with the staged manifest."""
    digest, sizes = _inventory(site, max_bytes)
    path = site / "refresh.json"
    if path.is_file():
        manifest = json.loads(path.read_text(encoding="utf-8"))
        if manifest.get("release_policy") == "sec_issuers_v1" and manifest.get("assets_sha256") != digest:
            raise ValueError("SEC publication assets differ from the manifest")
    return sizes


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
            max_directory_age_days: int = 7, sec_listings_only: bool = False) -> dict:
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
        if sec_listings_only:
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
        else:
            from .massive import read_eod, import_eod, read_price_status
            daily_prices = read_eod(data_root / "raw" / "market" / "massive-eod.json", as_of)
            price_summary = import_eod(db, daily_prices) if daily_prices else None
            from .fmp import fetch_caps, caps_csv, market_cap_api_key
            from .providers import read_snapshot
            symbols = [r[0] for r in db.execute("SELECT ticker FROM listing_observations WHERE snapshot_id=? AND classification='candidate_common' GROUP BY ticker HAVING COUNT(*)=1", (universe['snapshot_id'],))]
            caps_path = data_root / 'raw' / 'market' / 'fmp-caps.json'
            fmp_cap_key = market_cap_api_key()
            if fmp_cap_key:
                cap_data = (read_snapshot(caps_path, hours=36) if offline else
                            fetch_caps(fmp_cap_key, symbols, caps_path, as_of=as_of,
                                       max_requests=int(os.getenv('FMP_MAX_REQUESTS','100'))))
            else:
                cap_data = {'status': 'unconfigured', 'prices': {}}
            from .splits import fetch_splits
            from .sec_market_caps import merge_caps
            splits_path = data_root / 'raw' / 'market' / 'massive-splits.json'
            split_data = (fetch_splits(os.getenv('MASSIVE_API_KEY',''), splits_path, daily_prices['as_of'])
                          if daily_prices and not offline else read_snapshot(splits_path, hours=36))
            merged_caps = merge_caps(db, universe['snapshot_id'], cap_data, daily_prices['prices'] if daily_prices else {}, split_data, as_of)
            market_caps = caps_csv(merged_caps, data_root / 'exports' / 'market-caps.csv', as_of)
            screens = run_screens(db, config, as_of, data_root / "exports" / "screens.csv", market_caps=market_caps)
            from .world_bank_pilot import pilot_status
            pilot_path = data_root / "raw" / "macro" / "world-bank-us-population.json"
            pilot_cache_db = connect(data_root / "cache" / "provider-budget.sqlite")
            pilot_result = {"status": "disabled", "reason": "dataset rights review pending"}
            pilot_cache_db.close()
            pilot_db = connect(data_root / "cache" / "provider-budget.sqlite")
            try:
                pilot_health = pilot_status(pilot_db, pilot_path)
            except Exception:
                pilot_health = {"status": pilot_result.get("status", "unconfigured"),
                                "source": "World Bank"}
            finally:
                pilot_db.close()
            from .gscpi_pilot import POLICY as gscpi_policy
            from .gscpi_pilot import refresh_pilot as refresh_gscpi, status as gscpi_status
            gscpi_path = data_root / "raw" / "macro" / "gscpi.json"
            gscpi_db = connect(data_root / "cache" / "provider-budget.sqlite")
            gscpi_refresh = {"status": "not_attempted"}
            try:
                if not offline and gscpi_policy.expires_at > datetime.now(timezone.utc):
                    refresh_gscpi(gscpi_db, gscpi_path)
                    gscpi_refresh = {"status": "available"}
                elif gscpi_policy.expires_at <= datetime.now(timezone.utc):
                    gscpi_refresh = {"status": "blocked", "reason": "review_expired"}
                gscpi_health = gscpi_status(gscpi_db, gscpi_path)
            except Exception:
                gscpi_refresh = {"status": "unavailable", "reason": "provider_or_schema_failure"}
                gscpi_health = gscpi_status(gscpi_db, gscpi_path)
            finally:
                gscpi_db.close()
            from .gleif_pilot import read_status as gleif_status
            gleif_path = data_root / "raw" / "identity" / "gleif-search.json"
            gleif_health = gleif_status(gleif_path)
            report = build_report(db, staging / "index.html", as_of, price_csv=market_caps, external_data=True)
            report["provider_pilots"] = [{
                "source": "World Bank", "indicator": "US annual population",
                "status": pilot_health.get("status", "unconfigured"),
                "latest_period": pilot_health.get("latest_period"),
                "source_last_updated": pilot_health.get("source_last_updated"),
                "retrieved_at": pilot_health.get("retrieved_at"),
                "rows_cached": pilot_health.get("cached_rows", 0),
                "page": pilot_health.get("page"), "pages_total": pilot_health.get("pages_total"),
                "attribution": "The World Bank: World Development Indicators, SP.POP.TOTL.",
                "rights": "Dataset-specific source terms; underlying third party data noted.",
                "license_url": "https://www.worldbank.org/ext/en/legal/terms-conditions/datasets",
                "refresh_status": pilot_result.get("status", "not_attempted"),
                "refresh_reason": pilot_result.get("reason"),
            }, {
                "source": "Federal Reserve Bank of New York",
                "indicator": "Global Supply Chain Pressure Index (GSCPI)",
                "status": gscpi_health.get("status", "unconfigured"),
                "latest_vintage": gscpi_health.get("latest_vintage"),
                "latest_period": gscpi_health.get("latest_observation"),
                "latest_value": gscpi_health.get("latest_value"),
                "retrieved_at": gscpi_health.get("retrieved_at"),
                "rows_cached": gscpi_health.get("vintage_observations", 0),
                "attribution": gscpi_health.get("attribution"),
                "rights": "NY Fed Terms of Use permit business use and distribution with attribution; changes must be labeled.",
                "license_url": gscpi_health.get("terms_url"),
                "refresh_status": gscpi_refresh.get("status"),
                "refresh_reason": gscpi_refresh.get("reason"),
            }, {
                "source": "GLEIF",
                "indicator": "Global LEI entity identity candidates",
                "status": gleif_health.get("status", "unconfigured"),
                "rows_cached": gleif_health.get("candidate_count", 0),
                "retrieved_at": gleif_health.get("retrieved_at"),
                "source_last_updated": gleif_health.get("source_updated"),
                "attribution": gleif_health.get("attribution", "GLEIF Global LEI Index; CC0 1.0."),
                "rights": "CC0 1.0. Search results remain candidates; a human review is required before linking a LEI to an issuer.",
                "license_url": gleif_health.get("terms_url", "https://www.gleif.org/en/meta/lei-data-terms-of-use"),
                "refresh_status": gleif_health.get("status", "disabled"),
                "refresh_reason": gleif_health.get("reason"),
            }]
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
                    }
        if sec_listings_only:
            manifest.update({"release_policy": "sec_listings_only_v1",
                    "market_caps": {"status": "blocked", "fmp_status": "blocked",
                                    "fmp_available": 0, "sec_estimated": 0,
                                    "available": 0, "requested": len(symbols),
                                    "split_status": "blocked",
                                    "reason": "optional provider release review pending"},
                    "screen_runs": report["run_ids"], "market_prices": None,
                    "price_refresh": {"status": "blocked", "reason": "optional provider release review pending"},
                    "news_status": "blocked"})
        else:
            manifest.update({"market_caps": {"status":"available" if len(merged_caps["prices"])==len(symbols) else "partial" if merged_caps["prices"] else "unavailable", "fmp_status":cap_data.get("status"), "fmp_available":merged_caps["fmp_available"], "sec_estimated":merged_caps["sec_estimated"], "fallback_rejections":merged_caps["rejections"], "split_status":merged_caps["split_status"],"provider_status":cap_data.get("provider_status"),"diagnostics":cap_data.get("diagnostics",[])[:5],"requests":cap_data.get("requests",0),"rejected_rows":cap_data.get("rejected_rows",0),"available":len(merged_caps["prices"]),"requested":len(symbols)},
                    "screen_runs": report["run_ids"], "market_prices": price_summary, "price_refresh": read_price_status(data_root / "raw" / "market" / "massive-status.json", as_of), "news_status": report["news_status"]})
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
    p.add_argument("--sec-listings-only", action="store_true", help="Build without optional providers or their caches")
    p.add_argument("--offline", action="store_true")
    p.add_argument("--min-candidates", type=int, default=1000)
    p.add_argument("--min-facts-coverage", type=float, default=.5)
    p.add_argument("--max-directory-age-days", type=int, default=7)
    args = p.parse_args(argv)
    try:
        result = refresh(args.data_root, args.contact, args.submissions_zip, args.facts_zip,
                         as_of=args.as_of, config=args.config, nasdaq_file=args.nasdaq_file,
                         other_file=args.other_file, offline=args.offline, sec_listings_only=args.sec_listings_only,
                         min_candidates=args.min_candidates, min_facts_coverage=args.min_facts_coverage,
                         max_directory_age_days=args.max_directory_age_days)
    except (OSError, ValueError, KeyError, RuntimeError, json.JSONDecodeError) as error:
        print(f"refresh failed: {error}", file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

