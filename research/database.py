"""SQLite schema and ingestion. Preserve all SEC fact versions by accession."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from . import sec_fact_versions
from .reviewed_temporal import register_utc_key


def utcnow() -> str:
    return datetime.now(timezone.utc).isoformat()


# The current issuer row cannot reconstruct an earlier name. Retain only
# source observations, including conflicting names and repeat retrievals.
ISSUER_NAME_SCHEMA = """
CREATE TABLE IF NOT EXISTS issuer_name_observations (
 cik TEXT NOT NULL REFERENCES issuers(cik),
 source_sha256 TEXT NOT NULL REFERENCES sources(sha256),
 ticker TEXT NOT NULL, observed_at TEXT NOT NULL, name TEXT NOT NULL,
 PRIMARY KEY(cik,source_sha256,ticker,observed_at,name)
) WITHOUT ROWID;
"""


SCHEMA = """
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS issuers (
 cik TEXT PRIMARY KEY CHECK(length(cik)=10), name TEXT NOT NULL,
 sic TEXT, entity_type TEXT, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS security_observations (
 snapshot_id TEXT NOT NULL, cik TEXT NOT NULL REFERENCES issuers(cik),
 ticker TEXT NOT NULL, exchange TEXT NOT NULL DEFAULT '',
 source TEXT NOT NULL, observed_at TEXT NOT NULL,
 classification TEXT NOT NULL DEFAULT 'unverified',
 PRIMARY KEY(snapshot_id,cik,ticker,exchange)
);
CREATE INDEX IF NOT EXISTS idx_security_ticker ON security_observations(ticker);
CREATE INDEX IF NOT EXISTS idx_security_cik ON security_observations(cik,observed_at DESC);
CREATE TABLE IF NOT EXISTS sources (
 sha256 TEXT PRIMARY KEY, url TEXT NOT NULL, cache_path TEXT NOT NULL,
 retrieved_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS filings (
 cik TEXT NOT NULL REFERENCES issuers(cik), accession TEXT NOT NULL,
 form TEXT NOT NULL, filing_date TEXT NOT NULL, report_date TEXT,
 acceptance_datetime TEXT, primary_document TEXT,
 source_sha256 TEXT NOT NULL REFERENCES sources(sha256),
 PRIMARY KEY(cik,accession)
);
CREATE INDEX IF NOT EXISTS idx_filings_date ON filings(filing_date);
CREATE TABLE IF NOT EXISTS financial_facts (
 cik TEXT NOT NULL REFERENCES issuers(cik), taxonomy TEXT NOT NULL, tag TEXT NOT NULL,
 unit TEXT NOT NULL, start_date TEXT NOT NULL DEFAULT '', end_date TEXT NOT NULL,
 value_json TEXT NOT NULL, accession TEXT NOT NULL, form TEXT NOT NULL,
 filed_date TEXT NOT NULL, fiscal_year INTEGER, fiscal_period TEXT,
 frame TEXT NOT NULL DEFAULT '', source_sha256 TEXT NOT NULL REFERENCES sources(sha256),
 PRIMARY KEY(cik,taxonomy,tag,unit,start_date,end_date,accession,frame)
);
CREATE INDEX IF NOT EXISTS idx_facts_pit ON financial_facts(cik,tag,filed_date);
CREATE TABLE IF NOT EXISTS share_fact_conflicts (
 cik TEXT NOT NULL REFERENCES issuers(cik), observation_date TEXT NOT NULL,
 accession TEXT NOT NULL, filed_date TEXT NOT NULL,
 source_sha256 TEXT NOT NULL REFERENCES sources(sha256),
 PRIMARY KEY(cik,observation_date,accession,filed_date,source_sha256)
);
CREATE TABLE IF NOT EXISTS listing_snapshots (
 snapshot_id TEXT PRIMARY KEY, created_at TEXT NOT NULL,
 nasdaq_sha256 TEXT NOT NULL, other_sha256 TEXT NOT NULL,
 sec_snapshot_id TEXT NOT NULL, nasdaq_file_time TEXT NOT NULL,
 other_file_time TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS listing_observations (
 snapshot_id TEXT NOT NULL REFERENCES listing_snapshots(snapshot_id),
 ticker TEXT NOT NULL, exchange TEXT NOT NULL, security_name TEXT NOT NULL,
 etf TEXT NOT NULL, test_issue TEXT NOT NULL,
 classification TEXT NOT NULL, reason TEXT NOT NULL,
 cik TEXT REFERENCES issuers(cik), source_file TEXT NOT NULL,
 PRIMARY KEY(snapshot_id,ticker,exchange)
);
CREATE INDEX IF NOT EXISTS idx_listing_class ON listing_observations(snapshot_id,classification);
CREATE TABLE IF NOT EXISTS securities (
 security_id INTEGER PRIMARY KEY, ticker TEXT NOT NULL, exchange TEXT NOT NULL,
 cik TEXT REFERENCES issuers(cik), security_type TEXT NOT NULL,
 classification TEXT NOT NULL, last_seen_snapshot_id TEXT NOT NULL REFERENCES listing_snapshots(snapshot_id),
 UNIQUE(ticker,exchange)
);
CREATE INDEX IF NOT EXISTS idx_securities_cik ON securities(cik);
CREATE TABLE IF NOT EXISTS prices (
 security_id INTEGER NOT NULL REFERENCES securities(security_id), price_date TEXT NOT NULL,
 source TEXT NOT NULL, raw_close REAL, adjusted_close REAL,
 adjustment_policy TEXT NOT NULL, retrieved_at TEXT NOT NULL,
 PRIMARY KEY(security_id,price_date,source),
 CHECK(raw_close > 0 OR raw_close IS NULL),
 CHECK(adjusted_close > 0 OR adjusted_close IS NULL)
);
CREATE TABLE IF NOT EXISTS screen_runs (
 run_id TEXT PRIMARY KEY, strategy TEXT NOT NULL, as_of TEXT NOT NULL,
 snapshot_id TEXT NOT NULL REFERENCES listing_snapshots(snapshot_id),
 config_json TEXT NOT NULL, created_at TEXT NOT NULL,
 candidate_count INTEGER NOT NULL, scored_count INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS factor_values (
 run_id TEXT NOT NULL REFERENCES screen_runs(run_id),
 security_id INTEGER NOT NULL REFERENCES securities(security_id),
 factor TEXT NOT NULL, value REAL NOT NULL, period_end TEXT,
 PRIMARY KEY(run_id,security_id,factor)
);
CREATE TABLE IF NOT EXISTS screen_results (
 run_id TEXT NOT NULL REFERENCES screen_runs(run_id),
 security_id INTEGER NOT NULL REFERENCES securities(security_id),
 score REAL, rank INTEGER, exclusion_reason TEXT, peer_cohort TEXT NOT NULL,
 components_json TEXT NOT NULL,
 PRIMARY KEY(run_id,security_id)
);
CREATE INDEX IF NOT EXISTS idx_screen_rank ON screen_results(run_id,rank);
""" + sec_fact_versions.SCHEMA + ISSUER_NAME_SCHEMA


def connect(path: Path) -> sqlite3.Connection:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path)
    db.row_factory = sqlite3.Row
    db.executescript(SCHEMA)
    columns = {row[1] for row in db.execute("PRAGMA table_info(listing_snapshots)")}
    for column in ("nasdaq_file_time", "other_file_time"):
        if column not in columns:
            db.execute(f"ALTER TABLE listing_snapshots ADD COLUMN {column} TEXT NOT NULL DEFAULT ''")
    return db


def record_source(db: sqlite3.Connection, metadata: dict) -> None:
    db.execute("INSERT OR IGNORE INTO sources VALUES (?,?,?,?)",
               (metadata["sha256"], metadata["url"], metadata["cache_path"], metadata["retrieved_at"]))


def _observe_name(db, metadata, cik, name, ticker=""):
    """Keep the ticker-specific title separate from filing and facts names."""
    db.execute("INSERT OR IGNORE INTO issuer_name_observations VALUES (?,?,?,?,?)",
               (cik, metadata["sha256"], ticker, metadata["retrieved_at"], name))


def has_table(db, name):
    """Support read-only historical databases without running migrations."""
    return db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)).fetchone() is not None


def sync_securities(db: sqlite3.Connection, snapshot_id: str) -> int:
    """Refresh the latest security identity while retaining immutable listing snapshots."""
    rows = db.execute("SELECT ticker,exchange,cik,classification FROM listing_observations "
                      "WHERE snapshot_id=?", (snapshot_id,)).fetchall()
    with db:
        db.executemany(
            "INSERT INTO securities(ticker,exchange,cik,security_type,classification,last_seen_snapshot_id) "
            "VALUES(?,?,?,?,?,?) ON CONFLICT(ticker,exchange) DO UPDATE SET "
            "cik=excluded.cik,security_type=excluded.security_type,"
            "classification=excluded.classification,last_seen_snapshot_id=excluded.last_seen_snapshot_id",
            [(r["ticker"], r["exchange"], r["cik"],
              "provisional_common" if r["classification"] == "candidate_common" else "unverified",
              r["classification"], snapshot_id) for r in rows])
    return len(rows)


def latest_ticker_receipt(db):
    """Resolve the same latest SEC directory across ingestion, listing joins and CSV."""
    has_names = has_table(db, "issuer_name_observations")
    register_utc_key(db)
    # security_observations keeps first sight of a payload. The name ledger
    # also sees later, byte-identical directory receipts after a revision.
    repeats = ("""UNION ALL SELECT source_sha256,observed_at
                  FROM issuer_name_observations WHERE ticker<>''""" if has_names else "")
    return db.execute(f"""
        SELECT snapshot_id, observed_at FROM (
            SELECT snapshot_id,observed_at FROM security_observations WHERE exchange=''
            {repeats}
        ) WHERE yelsky_review_utc(observed_at) IS NOT NULL
        ORDER BY yelsky_review_utc(observed_at) DESC,snapshot_id DESC,observed_at DESC LIMIT 1
    """).fetchone()


def import_tickers(db: sqlite3.Connection, data: dict, metadata: dict) -> dict:
    """SEC typeahead map: current associations, NOT a verified common-stock universe."""
    if not isinstance(data, dict) or not data:
        raise ValueError("SEC ticker map is empty or malformed")
    rows = []
    for item in data.values():
        if not isinstance(item, dict) or not {"cik_str", "ticker", "title"} <= item.keys():
            raise ValueError("Malformed SEC ticker entry")
        from .sec import cik10
        if not isinstance(item["ticker"], str) or not isinstance(item["title"], str):
            raise ValueError("Missing ticker or issuer name")
        rows.append((cik10(item["cik_str"]), item["ticker"].strip().upper(), item["title"].strip()))
    if any(not ticker or not name for _, ticker, name in rows):
        raise ValueError("Missing ticker or issuer name")
    snapshot = metadata["sha256"]
    with db:
        record_source(db, metadata)
        for cik, ticker, name in rows:
            db.execute("INSERT INTO issuers(cik,name,updated_at) VALUES(?,?,?) "
                       "ON CONFLICT(cik) DO UPDATE SET name=excluded.name,updated_at=excluded.updated_at",
                       (cik, name, utcnow()))
            _observe_name(db, metadata, cik, name, ticker)
            db.execute("INSERT OR IGNORE INTO security_observations"
                       "(snapshot_id,cik,ticker,exchange,source,observed_at) VALUES(?,?,?,?,?,?)",
                       (snapshot, cik, ticker, "", metadata["url"], metadata["retrieved_at"]))
    return {"issuer_count": len(set(cik for cik, _, _ in rows)), "ticker_observations": len(rows),
            "snapshot_id": snapshot}


def import_submissions(db: sqlite3.Connection, data: dict, metadata: dict) -> dict:
    from .sec import cik10
    cik = cik10(data["cik"])
    name = data["name"].strip() if isinstance(data.get("name"), str) else ""
    if not name:
        raise ValueError("SEC submission has no issuer name")
    tickers, exchanges = data.get("tickers", []), data.get("exchanges", [])
    if len(tickers) != len(exchanges):
        raise ValueError("Ticker and exchange arrays have different lengths")
    recent = data.get("filings", {}).get("recent", {})
    required = ("accessionNumber", "form", "filingDate")
    size = len(recent.get("accessionNumber", []))
    if any(len(recent.get(key, [])) != size for key in required):
        raise ValueError("Inconsistent SEC filing columns")
    with db:
        record_source(db, metadata)
        db.execute("INSERT INTO issuers(cik,name,sic,entity_type,updated_at) VALUES(?,?,?,?,?) "
                   "ON CONFLICT(cik) DO UPDATE SET name=excluded.name,sic=excluded.sic,"
                   "entity_type=excluded.entity_type,updated_at=excluded.updated_at",
                   (cik, name, str(data.get("sic") or ""), data.get("entityType"), utcnow()))
        _observe_name(db, metadata, cik, name)
        for ticker, exchange in zip(tickers, exchanges):
            db.execute("INSERT OR IGNORE INTO security_observations"
                       "(snapshot_id,cik,ticker,exchange,source,observed_at) VALUES(?,?,?,?,?,?)",
                       (metadata["sha256"], cik, str(ticker).upper(), str(exchange),
                        metadata["url"], metadata["retrieved_at"]))
        for index in range(size):
            def col(key):
                values = recent.get(key, [])
                return values[index] if index < len(values) else None
            db.execute("INSERT OR REPLACE INTO filings VALUES(?,?,?,?,?,?,?,?)",
                       (cik, col("accessionNumber"), col("form"), col("filingDate"),
                        col("reportDate"), col("acceptanceDateTime"), col("primaryDocument"), metadata["sha256"]))
    return {"cik": cik, "recent_filings": size, "ticker_observations": len(tickers),
            "older_files_remaining": len(data.get("filings", {}).get("files", []))}


def import_companyfacts(db: sqlite3.Connection, data: dict, metadata: dict) -> dict:
    from .sec import cik10
    cik = cik10(data["cik"])
    facts = data.get("facts")
    if not isinstance(facts, dict):
        raise ValueError("SEC companyfacts has no facts object")
    rows = []
    # Companyfacts can contain multiple class contexts with identical SQL keys.
    # Preserve ambiguity before INSERT OR REPLACE could collapse those records.
    share_groups = {}
    for point in facts.get('dei', {}).get('EntityCommonStockSharesOutstanding', {}).get('units', {}).get('shares', []):
        if all(k in point for k in ('end','accn','filed','val')):
            group = (point['end'], point['accn'], point['filed'])
            value = point['val']
            canonical = str(float(value)) if isinstance(value,(int,float)) and not isinstance(value,bool) else json.dumps(value,sort_keys=True)
            share_groups.setdefault(group, set()).add(canonical)
    for taxonomy, tags in facts.items():
        for tag, item in tags.items():
            for unit, observations in item.get("units", {}).items():
                for point in observations:
                    if not all(k in point for k in ("end", "val", "accn", "form", "filed")):
                        raise ValueError(f"Incomplete SEC fact {taxonomy}:{tag}")
                    rows.append((cik, taxonomy, tag, unit, point.get("start") or "", point["end"],
                                 json.dumps(point["val"], allow_nan=False), point["accn"], point["form"],
                                 point["filed"], point.get("fy"), point.get("fp"), point.get("frame") or "",
                                 metadata["sha256"]))
    with db:
        record_source(db, metadata)
        name = data["entityName"].strip() if isinstance(data.get("entityName"), str) else ""
        db.execute("INSERT INTO issuers(cik,name,updated_at) VALUES(?,?,?) "
                   "ON CONFLICT(cik) DO NOTHING", (cik, name or cik, utcnow()))
        if name:
            _observe_name(db, metadata, cik, name)
        sec_fact_versions.retain_companyfacts(db, cik, rows)
        db.executemany("INSERT OR IGNORE INTO share_fact_conflicts VALUES(?,?,?,?,?)",
                       [(cik,*group,metadata['sha256']) for group,values in share_groups.items() if len(values)>1])
    return {"cik": cik, "facts_imported": len(rows)}
