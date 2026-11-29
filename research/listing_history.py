"""Point-in-time reads over immutable exchange-directory snapshots.

This module reports what a source snapshot contained by a cutoff. Snapshot
presence is not a legal effective date, and absence is not proof of delisting.
It deliberately does not merge ticker symbols into global instrument identities.
"""
from __future__ import annotations

import argparse
import json
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path




def _utc(value: str, *, field: str) -> datetime:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field}_requires_timestamp")
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError(f"{field}_invalid_timestamp") from exc
    if parsed.tzinfo is None:
        raise ValueError(f"{field}_requires_timezone")
    return parsed.astimezone(timezone.utc)


def _snapshot_datetime(value: str) -> datetime:
    """Parse stored snapshot time; reject bad/naive rows instead of guessing."""
    try:
        return _utc(value, field="snapshot_created_at")
    except ValueError as exc:
        raise ValueError("snapshot_timestamp_invalid") from exc


def _row_dict(row: sqlite3.Row) -> dict:
    return {key: row[key] for key in row.keys()}


def snapshot_as_of(db: sqlite3.Connection, as_of: str) -> dict:
    """Return the latest source snapshot observed at or before an aware cutoff."""
    cutoff = _utc(as_of, field="as_of")
    snapshots = db.execute(
        "SELECT snapshot_id,created_at,nasdaq_file_time,other_file_time,"
        "nasdaq_sha256,other_sha256,sec_snapshot_id FROM listing_snapshots"
    ).fetchall()
    eligible = []
    for row in snapshots:
        observed = _snapshot_datetime(row["created_at"])
        if observed <= cutoff:
            eligible.append((observed, row))
    if not eligible:
        raise LookupError("no_listing_snapshot_at_or_before_cutoff")
    _, chosen = max(eligible, key=lambda item: (item[0], item[1]["snapshot_id"]))
    listings = db.execute(
        "SELECT ticker,exchange,security_name,etf,test_issue,classification,"
        "reason,cik,source_file FROM listing_observations "
        "WHERE snapshot_id=? ORDER BY exchange,ticker",
        (chosen["snapshot_id"],),
    ).fetchall()
    return {
        "as_of": cutoff.isoformat().replace("+00:00", "Z"),
        "snapshot_id": chosen["snapshot_id"],
        "snapshot_observed_at": _snapshot_datetime(chosen["created_at"]).isoformat().replace("+00:00", "Z"),
        "directory_file_times": {
            "nasdaq": chosen["nasdaq_file_time"],
            "other": chosen["other_file_time"],
        },
        "source_hashes": {
            "nasdaq": chosen["nasdaq_sha256"],
            "other": chosen["other_sha256"],
        },
        "sec_snapshot_id": chosen["sec_snapshot_id"],
        "listing_count": len(listings),
        "listings": [_row_dict(row) for row in listings],
        "interpretation": "Listings present in the latest retained source snapshot observed by the cutoff. This does not establish legal effective dates, continued activity, or delisting.",
    }


def listing_history(db: sqlite3.Connection, *, as_of: str, ticker: str | None = None,
                    exchange: str | None = None) -> dict:
    """Return retained observations up to a cutoff, optionally by ticker/venue."""
    cutoff = _utc(as_of, field="as_of")
    rows = db.execute(
        "SELECT s.snapshot_id,s.created_at,s.nasdaq_file_time,s.other_file_time,"
        "s.nasdaq_sha256,s.other_sha256,s.sec_snapshot_id,o.ticker,o.exchange,"
        "o.security_name,o.etf,o.test_issue,o.classification,o.reason,o.cik,o.source_file "
        "FROM listing_snapshots s JOIN listing_observations o USING(snapshot_id) "
        "ORDER BY s.created_at,s.snapshot_id,o.exchange,o.ticker"
    ).fetchall()
    normalized_ticker = ticker.strip().upper() if ticker else None
    normalized_exchange = exchange.strip().upper() if exchange else None
    observations = []
    for row in rows:
        observed = _snapshot_datetime(row["created_at"])
        if observed > cutoff:
            continue
        if normalized_ticker and row["ticker"].upper() != normalized_ticker:
            continue
        if normalized_exchange and row["exchange"].upper() != normalized_exchange:
            continue
        record = _row_dict(row)
        record["snapshot_observed_at"] = observed.isoformat().replace("+00:00", "Z")
        observations.append(record)
    return {
        "as_of": cutoff.isoformat().replace("+00:00", "Z"),
        "filters": {"ticker": normalized_ticker, "exchange": normalized_exchange},
        "observation_count": len(observations),
        "observations": observations,
        "interpretation": "Each row is an observation in a retained source snapshot. Repeated symbols are not assumed to be the same instrument, and gaps do not prove delisting.",
    }


def audit_symbol(db: sqlite3.Connection, *, as_of: str, ticker: str,
                 exchange: str | None = None) -> dict:
    """Identify observed identity conflicts and gaps, without resolving instruments."""
    if not isinstance(ticker, str) or not ticker.strip():
        raise ValueError("ticker_required")
    if exchange is not None and (not isinstance(exchange, str) or not exchange.strip()):
        raise ValueError("exchange_required")
    ticker = ticker.strip().upper()
    exchange = exchange.strip().upper() if exchange is not None else None
    cutoff = _utc(as_of, field="as_of")
    snapshots = []
    for row in db.execute("SELECT snapshot_id,created_at,nasdaq_sha256,other_sha256,"
                          "sec_snapshot_id FROM listing_snapshots"):
        observed = _snapshot_datetime(row["created_at"])
        if observed <= cutoff:
            snapshots.append((observed, row))
    snapshots.sort(key=lambda pair: (pair[0], pair[1]["snapshot_id"]))
    if not snapshots:
        raise LookupError("no_listing_snapshot_at_or_before_cutoff")
    eligible = {row["snapshot_id"] for _, row in snapshots}
    sql = ("SELECT snapshot_id,ticker,exchange,security_name,cik,classification,"
           "etf,test_issue,reason,source_file FROM listing_observations WHERE upper(ticker)=?")
    params = [ticker]
    if exchange is not None:
        sql += " AND upper(exchange)=?"
        params.append(exchange)
    rows = [row for row in db.execute(sql, params) if row["snapshot_id"] in eligible]
    # Retain exact raw venue and ticker labels, even if case-folded search
    # matches more than one slot. No exchange aliases are inferred.
    slots = {}
    for row in rows:
        slots.setdefault((row["exchange"], row["ticker"]), {})[row["snapshot_id"]] = row
    result = []
    for (venue, symbol), observations in sorted(slots.items()):
        timeline = []
        ciks = set()
        names = set()
        unknown_cik = False
        seen = False
        missing_after_seen = False
        reappeared = False
        for observed, snapshot in snapshots:
            row = observations.get(snapshot["snapshot_id"])
            item = {"snapshot_id": snapshot["snapshot_id"],
                    "observed_at": observed.isoformat().replace("+00:00", "Z"),
                    "source_hashes": {"nasdaq": snapshot["nasdaq_sha256"],
                                      "other": snapshot["other_sha256"]},
                    "sec_snapshot_id": snapshot["sec_snapshot_id"],
                    "status": "present" if row is not None else "not_observed",
                    "observation": _row_dict(row) if row is not None else None}
            timeline.append(item)
            if row is None:
                missing_after_seen = missing_after_seen or seen
                continue
            reappeared = reappeared or missing_after_seen
            seen = True
            if row["cik"]:
                ciks.add(row["cik"])
            else:
                unknown_cik = True
            names.add(row["security_name"])
        flags = []
        if len(ciks) > 1:
            flags.append("conflicting_observed_ciks")
        if len(names) > 1:
            flags.append("security_name_changed")
        if unknown_cik:
            flags.append("missing_cik")
        if reappeared:
            flags.append("reappeared_after_snapshot_gap")
        if timeline[-1]["status"] == "not_observed":
            flags.append("not_observed_in_latest_snapshot")
        result.append({"ticker": symbol, "exchange": venue,
                       "observed_ciks": sorted(ciks),
                       "observed_names": sorted(names),
                       "review_flags": flags, "timeline": timeline})
    return {"as_of": cutoff.isoformat().replace("+00:00", "Z"),
            "filters": {"ticker": ticker, "exchange": exchange},
            "snapshot_count": len(snapshots), "slot_count": len(result),
            "multiple_observed_slots": len(result) > 1,
            "instrument_resolution": "unresolved",
            "slots": result,
            "interpretation": "Source observations only. Conflicts and gaps require review; "
                              "no instrument equivalence, legal validity, delisting or cross-listing is inferred."}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="yelsky-listing-history",
        description="Read retained listing snapshots at a point-in-time cutoff.",
    )
    parser.add_argument("--db", type=Path, default=Path("data/research.sqlite3"))
    parser.add_argument("--as-of", required=True, help="ISO timestamp with timezone, e.g. 2026-11-28T12:00:00Z")
    parser.add_argument("--ticker", help="Optional ticker filter for snapshot history")
    parser.add_argument("--exchange", help="Optional exact exchange filter")
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--history", action="store_true", help="Return all retained observations through the cutoff")
    modes.add_argument("--audit-symbol", action="store_true", help="Audit a ticker's observed venue slots and conflicts")
    args = parser.parse_args(argv)
    if args.audit_symbol and not args.ticker:
        parser.error("--audit-symbol requires --ticker")
    if not (args.history or args.audit_symbol) and (args.ticker or args.exchange):
        parser.error("--ticker and --exchange require --history or --audit-symbol")
    try:
        # Do not create a database or run schema migrations in a read-only tool.
        with closing(sqlite3.connect(args.db.resolve().as_uri() + "?mode=ro", uri=True)) as db:
            db.row_factory = sqlite3.Row
            if args.audit_symbol:
                result = audit_symbol(db, as_of=args.as_of, ticker=args.ticker, exchange=args.exchange)
            elif args.history:
                result = listing_history(db, as_of=args.as_of, ticker=args.ticker, exchange=args.exchange)
            else:
                result = snapshot_as_of(db, args.as_of)
        print(json.dumps(result, ensure_ascii=True, indent=2))
        return 0
    except (LookupError, ValueError, sqlite3.Error) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    raise SystemExit(main())
