"""Command-line entry point; no network activity at import time."""
from __future__ import annotations

import argparse
import csv
import json
import os
import sqlite3
import sys
from contextlib import closing
from datetime import date
from pathlib import Path

from .batch import ingest_batch, ingest_candidates
from .bulk import import_bulk
from .database import connect, has_table, import_companyfacts, import_submissions, import_tickers
from .listings import build_universe, download_directories, export_universe
from .model import build_model
from .prices import POLICIES, import_price_csv
from .report import build_report
from .reviewed_temporal import register_utc_key
from .screening import run_screens
from .sec import SECClient, cik10


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="erl", description="SEC issuer and filing ingestion")
    p.add_argument("--db", type=Path, default=Path("data/research.sqlite3"))
    p.add_argument("--cache", type=Path, default=Path("data/raw/sec"))
    p.add_argument("--contact", default=os.getenv("SEC_CONTACT"),
                   help="Actual contact email required for SEC requests (or SEC_CONTACT)")
    p.add_argument("--offline", action="store_true", help="Use cached responses only")
    sub = p.add_subparsers(dest="command", required=True)
    sub.add_parser("sync-tickers", help="Snapshot SEC ticker/CIK discovery map")
    ingest = sub.add_parser("ingest", help="Import one issuer's recent submissions and companyfacts")
    ingest.add_argument("cik", help="Numeric SEC central index key")
    ingest.add_argument("--no-facts", action="store_true")
    batch = sub.add_parser("batch-ingest", help="Automatically ingest a bounded SEC ticker-map sample")
    batch.add_argument("--limit", type=int, default=25, help="Number of CIKs to examine, 1-1000")
    batch.add_argument("--offset", type=int, default=0, help="Number of CIKs to skip in CIK order")
    batch.add_argument("--sic-prefix", help="Filter by SEC issuer SIC prefix, after reading submissions")
    batch.add_argument("--facts", action="store_true", help="Also import XBRL facts for matching issuers")
    batch.add_argument("--skip-existing", action="store_true", help="Reuse existing SIC/filings and facts")
    candidates = sub.add_parser("ingest-candidates", help="Import financial facts for classified common-share candidates")
    candidates.add_argument("--limit", type=int, default=25, help="Maximum unique CIKs, 1-1000")
    candidates.add_argument("--offset", type=int, default=0, help="CIKs to skip in latest universe")
    candidates.add_argument("--sic-prefix", help="Only issuers with previously loaded matching SIC")
    bulk = sub.add_parser("bulk-ingest", help="Import the current universe from downloaded SEC nightly ZIPs")
    bulk.add_argument("--submissions-zip", type=Path, required=True)
    bulk.add_argument("--facts-zip", type=Path, required=True)
    bulk.add_argument("--as-of", default=date.today().isoformat())
    bulk.add_argument("--limit", type=int, help="Optional 1-1000 company pilot; default all candidates")
    bulk.add_argument("--offset", type=int, default=0)
    sub.add_parser("entity-migrate", help="Reconcile additive issuer and listing identities")
    sub.add_parser("entity-rollback", help="Remove only the additive identity pilot tables")
    identity = sub.add_parser("entity-resolve", help="Resolve all observed identifier candidates")
    identity.add_argument("scheme", choices=["CIK", "TICKER"])
    identity.add_argument("value")
    identity.add_argument("--scope", help="SEC for CIK, exact exchange for ticker")
    identity.add_argument("--as-of", help="ISO observation cutoff with explicit timezone")
    sub.add_parser("status", help="Show database counts")
    export = sub.add_parser("export", help="Export ticker observations as CSV")
    export.add_argument("--out", type=Path, required=True)
    export.add_argument("--snapshot", help="SHA-256 snapshot ID; default latest by retrieval timestamp")
    universe = sub.add_parser("build-universe", help="Classify current exchange listings against SEC tickers")
    universe.add_argument("--nasdaq-file", type=Path, help="Local Nasdaq-listed directory snapshot")
    universe.add_argument("--other-file", type=Path, help="Local other-exchange directory snapshot")
    universe.add_argument("--out", type=Path, default=Path("data/exports/universe.csv"))
    filtered = sub.add_parser("export-universe", help="Export a saved listing snapshot, optionally by issuer SIC")
    filtered.add_argument("--snapshot", required=True)
    filtered.add_argument("--sic-prefix")
    filtered.add_argument("--classification", choices=["candidate_common", "excluded", "review"])
    filtered.add_argument("--out", type=Path, required=True)
    report = sub.add_parser("research-report", help="Create a standalone research dashboard and CSV")
    report.add_argument("--out", type=Path, default=Path("data/exports/research.html"))
    report.add_argument("--as-of", default=date.today().isoformat(), help="Decision date, YYYY-MM-DD")
    report.add_argument("--market-caps", type=Path, help="Optional ticker,as_of,market_cap_usd CSV for value screen")
    report.add_argument("--sic-prefix", help="Limit to previously loaded SEC SIC prefix")
    screen = sub.add_parser("run-screens", help="Save percentile factors, exclusion reasons, rankings and CSVs")
    screen.add_argument("--config", type=Path, default=Path("config/screens.json"))
    screen.add_argument("--as-of", default=date.today().isoformat())
    screen.add_argument("--market-caps", type=Path, help="Verified dated market caps, optional for value")
    screen.add_argument("--strategy", help="One configured strategy; default all")
    screen.add_argument("--out", type=Path, default=Path("data/exports/screens.csv"))
    price = sub.add_parser("import-prices", help="Import a permitted historical Close CSV with explicit provenance")
    price.add_argument("csv", type=Path)
    price.add_argument("--source", required=True, help="Provider or URL, plus verify usage rights")
    price.add_argument("--adjustment-policy", choices=sorted(POLICIES), required=True)
    price.add_argument("--ticker", help="Required when CSV lacks Ticker column")
    price.add_argument("--exchange", help="Disambiguate duplicate ticker listings")
    sub.add_parser("price-status", help="Show stored price coverage and adjustment policies")
    model = sub.add_parser("build-model", help="Generate an editable SEC-sourced valuation workbook for a ticker")
    model.add_argument("ticker")
    model.add_argument("--as-of", default=date.today().isoformat())
    model.add_argument("--exchange", help="Disambiguate listings")
    model.add_argument("--assumptions", type=Path, help="JSON with editable model assumptions")
    model.add_argument("--out", type=Path, required=True, help="Output .xlsx path")
    gleif_search = sub.add_parser("gleif-search", help="Run one bounded GLEIF legal-name search and save a private candidate snapshot")
    gleif_search.add_argument("query", help="Legal entity name to search")
    gleif_search.add_argument("--out", type=Path, default=Path("data/raw/identity/gleif-search.json"),
                              help="Private JSON snapshot output path")
    gleif_review = sub.add_parser("gleif-import-review", help="Import analyst-confirmed LEI links exported from the dashboard")
    gleif_review.add_argument("ledger", type=Path, help="JSON review ledger exported by the dashboard")
    relationship_review = sub.add_parser("relationship-import-review", help="Import analyst-confirmed disclosed relationships into the private graph")
    relationship_review.add_argument("ledger", type=Path, help="JSON review ledger exported by the Exposure graph workspace")
    relationship_export = sub.add_parser("relationship-export", help="Export the private disclosed relationship graph for browser review")
    relationship_export.add_argument("--out", type=Path, required=True)
    return p


def export_snapshot(db, output: Path, snapshot: str | None) -> dict:
    has_names = has_table(db, "issuer_name_observations")
    received = None
    if snapshot is None:
        register_utc_key(db)
        # security_observations keeps first sight of a payload. The name ledger
        # also sees later, byte-identical directory receipts after a revision.
        repeats = ("""UNION ALL SELECT source_sha256,observed_at
                      FROM issuer_name_observations WHERE ticker<>''""" if has_names else "")
        row = db.execute(f"""
            SELECT snapshot_id, observed_at FROM (
                SELECT snapshot_id,observed_at FROM security_observations WHERE exchange=''
                {repeats}
            ) WHERE yelsky_review_utc(observed_at) IS NOT NULL
            ORDER BY yelsky_review_utc(observed_at) DESC,snapshot_id DESC,observed_at DESC LIMIT 1
        """).fetchone()
        if not row:
            raise ValueError("No SEC ticker snapshot exists; run sync-tickers first")
        snapshot, received = row
    # Explicit hashes retain their original observation. Do not backfill a
    # pre-ledger snapshot or a disputed title with today's issuer name.
    title = "NULL"
    if has_names:
        title = """(SELECT CASE WHEN COUNT(*)=1 THEN MIN(n.name) END
                    FROM issuer_name_observations n
                    WHERE n.cik=s.cik AND n.source_sha256=s.snapshot_id
                      AND n.ticker=s.ticker AND n.observed_at=COALESCE(:stamp,s.observed_at))"""
    records = db.execute(f"""
        SELECT s.cik,s.ticker,{title},s.source,COALESCE(:stamp,s.observed_at),s.classification
        FROM security_observations s
        WHERE s.snapshot_id=:snapshot AND s.exchange='' ORDER BY s.ticker,s.cik
    """, {"stamp": received, "snapshot": snapshot}).fetchall()
    if not records:
        raise ValueError("Snapshot has no SEC ticker observations")
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["cik", "ticker", "issuer_name", "source", "observed_at_utc", "classification"])
        writer.writerows(records)
    return {"snapshot_id": snapshot, "rows": len(records), "output": str(output)}


def main(argv: list[str] | None = None) -> int:
    args = parser().parse_args(argv)
    try:
        if args.command == "ingest":
            args.cik = cik10(args.cik)
        with closing(connect(args.db)) as db, db:
            if args.command == "entity-migrate":
                from .entities import migrate
                result = migrate(db)
            elif args.command == "entity-rollback":
                from .entities import rollback
                rollback(db)
                result = {"entity_pilot": "removed"}
            elif args.command == "entity-resolve":
                from .entities import resolve
                value = cik10(args.value) if args.scheme == "CIK" else args.value.strip().upper()
                result = {"entity_ids": resolve(db, args.scheme, value,
                                               scope=args.scope, as_of=args.as_of)}
            elif args.command == "gleif-search":
                from .gleif_pilot import fetch_candidates, persist_candidates, save_snapshot
                candidates = fetch_candidates(db, args.query)
                persist_candidates(db, candidates)
                save_snapshot(candidates, args.out)
                result = {"query": candidates["query"],
                          "candidate_count": len(candidates["candidates"]),
                          "retrieved_at": candidates["retrieved_at"],
                          "output": str(args.out), "policy": "gleif-lei-name-search-v1",
                          "identity_links_created": 0}
            elif args.command == "gleif-import-review":
                from .gleif_pilot import import_review_ledger
                ledger = json.loads(args.ledger.read_text(encoding="utf-8"))
                result = import_review_ledger(db, ledger)
            elif args.command == "relationship-import-review":
                from .disclosed_relationships import import_review_ledger
                ledger = json.loads(args.ledger.read_text(encoding="utf-8"))
                result = import_review_ledger(db, ledger)
            elif args.command == "relationship-export":
                from .disclosed_relationships import export_ledger
                result = export_ledger(db, args.out)
            elif args.command == "status":
                result = {table: db.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
                          for table in ("issuers", "securities", "security_observations", "filings",
                                        "financial_facts", "prices", "factor_values", "screen_runs",
                                        "screen_results", "sources")}
            elif args.command == "price-status":
                current = db.execute("SELECT COUNT(*) FROM securities WHERE classification='candidate_common' "
                                     "AND last_seen_snapshot_id=(SELECT snapshot_id FROM listing_snapshots "
                                     "ORDER BY created_at DESC,snapshot_id DESC LIMIT 1)").fetchone()[0]
                covered = db.execute("SELECT COUNT(DISTINCT p.security_id) FROM prices p "
                                     "JOIN securities s ON s.security_id=p.security_id "
                                     "WHERE s.classification='candidate_common' AND s.last_seen_snapshot_id="
                                     "(SELECT snapshot_id FROM listing_snapshots "
                                     "ORDER BY created_at DESC,snapshot_id DESC LIMIT 1)").fetchone()[0]
                result = {"observations": db.execute("SELECT COUNT(*) FROM prices").fetchone()[0],
                          "securities": db.execute("SELECT COUNT(DISTINCT security_id) FROM prices").fetchone()[0],
                          "current_candidates": current, "current_candidates_with_prices": covered,
                          "candidate_coverage_pct": round(100 * covered / current, 2) if current else 0,
                          "sources": [dict(row) for row in db.execute(
                              "SELECT source,adjustment_policy,COUNT(*) AS observations,"
                              "MIN(price_date) AS earliest,MAX(price_date) AS latest "
                              "FROM prices GROUP BY source,adjustment_policy ORDER BY source")]}
            elif args.command == "import-prices":
                result = import_price_csv(db, args.csv, source=args.source,
                                          policy=args.adjustment_policy, ticker=args.ticker,
                                          exchange=args.exchange)
            elif args.command == "bulk-ingest":
                result = import_bulk(db, args.submissions_zip, args.facts_zip,
                                     as_of=args.as_of, limit=args.limit, offset=args.offset,
                                     progress=lambda n, total, cik: print(f"{n}/{total} {cik}", file=sys.stderr))
            elif args.command == "build-model":
                result = build_model(db, args.ticker, args.as_of, args.out,
                                     args.assumptions, args.exchange)
            elif args.command == "run-screens":
                result = run_screens(db, args.config, args.as_of, args.out,
                                     args.market_caps, args.strategy)
            elif args.command == "export":
                result = export_snapshot(db, args.out, args.snapshot)
            elif args.command == "export-universe":
                result = {"rows": export_universe(db, args.snapshot, args.out,
                                                   args.sic_prefix, args.classification),
                          "output": str(args.out)}
            elif args.command == "research-report":
                result = build_report(db, args.out, args.as_of, args.market_caps, args.sic_prefix)
            elif args.command == "build-universe":
                if bool(args.nasdaq_file) != bool(args.other_file):
                    raise ValueError("Provide both directory files or neither")
                if args.nasdaq_file:
                    nasdaq_path, other_path = args.nasdaq_file, args.other_file
                else:
                    if args.offline:
                        raise ValueError("Offline build requires --nasdaq-file and --other-file")
                    nasdaq_path, other_path = download_directories(args.cache / "listings", args.contact)
                result = build_universe(db, nasdaq_path, other_path, args.out)
            else:
                client = SECClient(args.contact, args.cache)
                if args.command == "sync-tickers":
                    data, metadata = client.tickers(offline=args.offline)
                    result = import_tickers(db, data, metadata)
                elif args.command == "batch-ingest":
                    result = ingest_batch(db, client, limit=args.limit, offset=args.offset,
                                          sic_prefix=args.sic_prefix,
                                          facts=args.facts, skip_existing=args.skip_existing,
                                          offline=args.offline,
                                          progress=lambda n, total, cik: print(f"{n}/{total} {cik}", file=sys.stderr))
                elif args.command == "ingest-candidates":
                    result = ingest_candidates(db, client, limit=args.limit, offset=args.offset,
                                               sic_prefix=args.sic_prefix, offline=args.offline,
                                               progress=lambda n, total, cik: print(f"{n}/{total} {cik}", file=sys.stderr))
                else:
                    submissions, metadata = client.submissions(args.cik, offline=args.offline)
                    if cik10(submissions["cik"]) != args.cik:
                        raise ValueError("Submissions CIK does not match request")
                    result = import_submissions(db, submissions, metadata)
                    if not args.no_facts:
                        facts, fact_metadata = client.companyfacts(args.cik, offline=args.offline)
                        if cik10(facts["cik"]) != args.cik:
                            raise ValueError("Companyfacts CIK does not match request")
                        result.update(import_companyfacts(db, facts, fact_metadata))
        print(json.dumps(result, indent=2, sort_keys=True))
        return 0
    except (OSError, ValueError, KeyError, RuntimeError, json.JSONDecodeError, sqlite3.Error) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

