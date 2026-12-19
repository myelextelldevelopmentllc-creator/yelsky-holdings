"""Build a clean, current SEC issuer dataset without exchange or price feeds."""
from collections import defaultdict
from contextlib import closing
from datetime import date, datetime, timezone
from hashlib import sha256
import json
import os
from pathlib import Path
import re

from .bulk import import_bulk
from .database import connect, import_tickers, utcnow
from .sec import SECClient, TICKERS_URL, cik10

POLICY = "sec_issuers_v1"
# Preserve existing venue keys used by saved research. No claim about instrument type.
VENUES = {"NASDAQ": "NASDAQ", "NYSE": "N", "NYSE AMERICAN": "A",
          "NYSE ARCA": "P", "CBOE": "Z", "BATS": "Z"}


def seed(db, tickers, metadata):
    if db.execute("SELECT 1 FROM listing_snapshots").fetchone():
        raise ValueError("Use an empty issuer database")
    source = import_tickers(db, tickers, metadata)["snapshot_id"]
    snapshot = sha256((POLICY + ":" + source).encode()).hexdigest()
    db.execute("INSERT INTO listing_snapshots VALUES (?,?,?,?,?,?,?)",
               (snapshot, utcnow(), "", "", source, "", ""))
    symbols = defaultdict(set)
    for item in tickers.values():
        symbol = item["ticker"].strip().upper()
        if re.fullmatch(r"[A-Z][A-Z0-9.-]{0,14}", symbol):
            symbols[symbol].add(cik10(item["cik_str"]))
    db.executemany("INSERT INTO listing_observations VALUES (?,?,'','','','','sec_pending',"
                   "'unconfirmed',?,?)", [(snapshot, ticker, next(iter(ciks)), TICKERS_URL)
                                          for ticker, ciks in symbols.items() if len(ciks) == 1])
    return snapshot


def reconcile(db, snapshot, as_of):
    """Only exact issuer/ticker matches in submissions with eligible dollar facts."""
    matches = defaultdict(set)
    for row in db.execute("""
        SELECT l.ticker, l.cik, i.name, o.exchange
        FROM listing_observations l JOIN issuers i ON i.cik=l.cik
        JOIN security_observations o ON o.cik=l.cik AND o.ticker=l.ticker
        WHERE l.snapshot_id=? AND l.classification='sec_pending' AND o.exchange!=''
        AND EXISTS (SELECT 1 FROM financial_facts f WHERE f.cik=l.cik AND f.unit='USD'
                    AND f.filed_date<? AND f.end_date<=f.filed_date)
        """, (snapshot, as_of)):
        matches[row["ticker"], row["cik"], row["name"]].add(row["exchange"].upper())
    rows = []
    for (ticker, cik, name), venues in matches.items():
        if len(venues) == 1 and (venue := VENUES.get(next(iter(venues)))):
            rows.append((venue, name, snapshot, ticker, cik))
    db.executemany("""UPDATE listing_observations SET exchange=?, security_name=?,
        classification='sec_issuer', reason='sec_ticker_association'
        WHERE snapshot_id=? AND ticker=? AND cik=? AND classification='sec_pending'""", rows)
    db.execute("DELETE FROM listing_observations WHERE snapshot_id=? AND classification='sec_pending'",
               (snapshot,))
    return len({r[-1] for r in rows}), len(rows)


def verify_source_dates(as_of, *dates):
    for value in dates:
        if not value or not 1 <= (date.fromisoformat(as_of) - date.fromisoformat(value)).days <= 5:
            raise ValueError("Recent eligible submissions and financial facts are required")


def main():
    root = Path("data/sec-build")
    root.mkdir(parents=True, exist_ok=False)
    as_of = datetime.now(timezone.utc).date().isoformat()
    client = SECClient(os.environ["SEC_CONTACT"], Path("data/raw/sec"))
    tickers, metadata = client.get_json(TICKERS_URL, max_age_seconds=0)
    with closing(connect(root / "issuers.sqlite3")) as db, db:
        # A disposable database on an isolated runner. Never publish a partial build.
        db.execute("PRAGMA synchronous=NORMAL")
        db.execute("PRAGMA cache_size=-131072")
        snapshot = seed(db, tickers, metadata)
        bulk = import_bulk(db, Path("data/submissions.zip"), Path("data/companyfacts.zip"),
                           as_of=as_of, progress=lambda n, total, cik:
                           print(f"EDGAR {n}/{total}", flush=True) if n % 500 == 0 else None)
        issuers, symbols = reconcile(db, snapshot, as_of)
        print(f"Matched {issuers} issuers and {symbols} tickers from {bulk['candidates']} CIKs")
        if issuers < 3000 or issuers < .3 * bulk["candidates"]:
            raise ValueError("SEC issuer coverage below minimum")
        latest = {}
        for table, field in (("filings", "filing_date"), ("financial_facts", "filed_date")):
            latest[table] = db.execute(f"""SELECT MAX({field}) FROM {table}
                WHERE {field}<? AND cik IN (SELECT cik FROM listing_observations)""",
                                       (as_of,)).fetchone()[0]
        print("Latest eligible dates", latest)
        verify_source_dates(as_of, *latest.values())
        if db.execute("PRAGMA quick_check").fetchone()[0] != "ok":
            raise ValueError("SEC database integrity check failed")
        manifest = {"release_policy": POLICY, "snapshot_id": snapshot, "as_of": as_of,
                    "source_commit": os.environ["GITHUB_SHA"], "sec_issuers": issuers,
                    "symbols": symbols, "latest": latest, "ticker_map_sha256": metadata["sha256"],
                    "retrieved_at": metadata["retrieved_at"],
                    **{key: bulk[key] for key in ("candidates", "facts_with_rows", "fact_rows",
                                                  "submissions_zip_sha256", "companyfacts_zip_sha256")}}
    print(json.dumps(manifest))
    (root / "sources.json").write_text(json.dumps(manifest))


if __name__ == "__main__":
    main()
