"""Opt-in local price imports with explicit provenance and adjustment status."""
from __future__ import annotations

import csv
import math
from datetime import date
from pathlib import Path

from .database import utcnow, sync_securities

POLICIES = {"unknown", "unadjusted", "split_adjusted", "total_return_adjusted"}


def import_price_csv(db, path: Path, *, source: str, policy: str,
                     ticker: str | None = None, exchange: str | None = None) -> dict:
    if policy not in POLICIES or not source.strip() or len(source) > 120:
        raise ValueError("Set a source and adjustment policy: " + ", ".join(sorted(POLICIES)))
    snapshot = db.execute("SELECT snapshot_id FROM listing_snapshots "
                          "ORDER BY created_at DESC,snapshot_id DESC LIMIT 1").fetchone()
    if not snapshot:
        raise ValueError("Build the listing universe before importing prices")
    sync_securities(db, snapshot[0])
    with Path(path).open(newline="", encoding="utf-8-sig") as file:
        reader = csv.DictReader(file)
        fields = {name.lower(): name for name in (reader.fieldnames or [])}
        if not {"date", "close"} <= fields.keys() or (not ticker and "ticker" not in fields):
            raise ValueError("CSV needs Date,Close and either Ticker or --ticker")
        staged = []
        for line, row in enumerate(reader, 2):
            symbol = (ticker or row.get(fields.get("ticker", "")) or "").strip().upper()
            when = date.fromisoformat(row[fields["date"]].strip()).isoformat()
            close = float(row[fields["close"]])
            adjusted = row.get(fields.get("adjusted_close", "")) or ""
            adjusted_value = float(adjusted) if adjusted.strip() else None
            if (not symbol or when > date.today().isoformat() or not math.isfinite(close) or close <= 0
                    or (adjusted_value is not None and (not math.isfinite(adjusted_value) or adjusted_value <= 0))):
                raise ValueError(f"Invalid price on CSV line {line}")
            if policy == "unknown" and adjusted_value is not None:
                raise ValueError("Cannot label adjusted_close with unknown adjustment policy")
            matches = db.execute("SELECT security_id FROM securities WHERE ticker=? "
                                 "AND last_seen_snapshot_id=? AND (? IS NULL OR exchange=?)",
                                 (symbol, snapshot[0], exchange, exchange)).fetchall()
            if len(matches) != 1:
                raise ValueError(f"Ticker {symbol} must match exactly one current security; pass --exchange if needed")
            staged.append((matches[0][0], when, source.strip(), close, adjusted_value, policy, utcnow()))
    if not staged:
        raise ValueError("Price CSV is empty")
    with db:
        db.executemany("INSERT INTO prices VALUES(?,?,?,?,?,?,?) ON CONFLICT(security_id,price_date,source) "
                       "DO UPDATE SET raw_close=excluded.raw_close,adjusted_close=excluded.adjusted_close,"
                       "adjustment_policy=excluded.adjustment_policy,retrieved_at=excluded.retrieved_at", staged)
    return {"source": source, "rows": len(staged), "snapshot_id": snapshot[0],
            "adjustment_policy": policy}
