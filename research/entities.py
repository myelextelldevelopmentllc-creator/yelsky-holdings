"""Additive identity pilot for existing SEC issuers and exchange listings.

Identifiers describe observed associations, not verified instrument equivalence.
All writes use a savepoint so callers retain transaction ownership.
"""
from __future__ import annotations

import sqlite3
from uuid import NAMESPACE_URL, uuid5

from .database import utcnow

TABLES = (
    "entity_registry",
    "entity_identifiers",
    "entity_issuer_links",
    "entity_listing_links",
)
DDL = (
    "CREATE TABLE IF NOT EXISTS entity_registry ("
    "entity_id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('issuer','listing')), "
    "created_at TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS entity_identifiers ("
    "entity_id TEXT NOT NULL REFERENCES entity_registry(entity_id), "
    "scheme TEXT NOT NULL, value TEXT NOT NULL, scope TEXT NOT NULL, "
    "observed_at TEXT NOT NULL, source TEXT NOT NULL, "
    "PRIMARY KEY(entity_id,scheme,value,scope,observed_at,source))",
    "CREATE INDEX IF NOT EXISTS idx_entity_identifier_lookup ON "
    "entity_identifiers(scheme,value,scope,observed_at)",
    "CREATE TABLE IF NOT EXISTS entity_issuer_links ("
    "cik TEXT PRIMARY KEY REFERENCES issuers(cik), "
    "entity_id TEXT NOT NULL UNIQUE REFERENCES entity_registry(entity_id))",
    "CREATE TABLE IF NOT EXISTS entity_listing_links ("
    "security_id INTEGER PRIMARY KEY REFERENCES securities(security_id), "
    "entity_id TEXT NOT NULL UNIQUE REFERENCES entity_registry(entity_id))",
)


def _entity_id(kind: str, *parts: str) -> str:
    import json
    return str(uuid5(NAMESPACE_URL, 'https://yelsky.local/identity/' +
                     json.dumps([kind, *parts], separators=(',', ':'))))


def migrate(db: sqlite3.Connection) -> dict:
    """Create and reconcile the pilot from immutable source observations.

    Listing IDs identify exchange/ticker slots, never an inferred global security.
    Reused symbols remain observations and require later instrument resolution.
    """
    db.execute('SAVEPOINT entity_migration')
    try:
        for statement in DDL:
            db.execute(statement)
        now = utcnow()
        for row in db.execute('SELECT cik FROM issuers ORDER BY cik').fetchall():
            cik = row['cik']
            entity_id = _entity_id('issuer', cik)
            db.execute('INSERT OR IGNORE INTO entity_registry VALUES (?,?,?)',
                       (entity_id, 'issuer', now))
            db.execute('INSERT OR IGNORE INTO entity_issuer_links VALUES (?,?)',
                       (cik, entity_id))
        # A source observation establishes when an identifier was known.
        db.execute("INSERT OR IGNORE INTO entity_identifiers "
                   "SELECT l.entity_id,'CIK',o.cik,'SEC',o.observed_at,o.source "
                   "FROM security_observations o JOIN entity_issuer_links l USING(cik)")
        db.execute("INSERT OR IGNORE INTO entity_identifiers "
                   "SELECT l.entity_id,'CIK',f.cik,'SEC',s.retrieved_at,s.url "
                   "FROM filings f JOIN sources s ON s.sha256=f.source_sha256 "
                   "JOIN entity_issuer_links l ON l.cik=f.cik")
        db.execute("INSERT OR IGNORE INTO entity_identifiers "
                   "SELECT l.entity_id,'CIK',f.cik,'SEC',s.retrieved_at,s.url "
                   "FROM financial_facts f JOIN sources s ON s.sha256=f.source_sha256 "
                   "JOIN entity_issuer_links l ON l.cik=f.cik")
        for row in db.execute('SELECT security_id,ticker,exchange FROM securities').fetchall():
            entity_id = _entity_id('listing', row['exchange'], row['ticker'])
            db.execute('INSERT OR IGNORE INTO entity_registry VALUES (?,?,?)',
                       (entity_id, 'listing', now))
            db.execute('INSERT OR IGNORE INTO entity_listing_links VALUES (?,?)',
                       (row['security_id'], entity_id))
        db.execute("INSERT OR IGNORE INTO entity_identifiers "
                   "SELECT l.entity_id,'TICKER',o.ticker,o.exchange,s.created_at,"
                   "o.source_file || '#' || o.snapshot_id "
                   "FROM listing_observations o "
                   "JOIN listing_snapshots s USING(snapshot_id) "
                   "JOIN securities sec ON sec.ticker=o.ticker AND sec.exchange=o.exchange "
                   "JOIN entity_listing_links l USING(security_id)")
        result = {table: db.execute(f'SELECT COUNT(*) FROM {table}').fetchone()[0]
                  for table in TABLES}
        db.execute('RELEASE entity_migration')
        return result
    except BaseException:
        db.execute('ROLLBACK TO entity_migration')
        db.execute('RELEASE entity_migration')
        raise


def resolve(db: sqlite3.Connection, scheme: str, value: str, *,
            scope: str | None = None, as_of: str | None = None) -> list[str]:
    """Return every candidate known by an observation cutoff; ambiguity is retained.

    The cutoff is a retrieval/observation timestamp, not legal validity or proof
    that a historical listing remains active. Use full ISO UTC timestamps.
    """
    from datetime import datetime, timezone
    if as_of is not None:
        cutoff = datetime.fromisoformat(as_of.replace('Z', '+00:00'))
        if cutoff.tzinfo is None:
            raise ValueError('as_of requires an explicit timezone')
        as_of = cutoff.astimezone(timezone.utc).isoformat()
    query = 'SELECT DISTINCT entity_id FROM entity_identifiers WHERE scheme=? AND value=?'
    params = [scheme, value]
    if scope is not None:
        query += ' AND scope=?'
        params.append(scope)
    if as_of is not None:
        query += ' AND julianday(observed_at)<=julianday(?)'
        params.append(as_of)
    return [row[0] for row in db.execute(query + ' ORDER BY entity_id', params)]


def rollback(db: sqlite3.Connection) -> None:
    """Remove only pilot-owned tables, preserving legacy records and caller writes."""
    db.execute('SAVEPOINT entity_rollback')
    try:
        for table in reversed(TABLES):
            db.execute(f'DROP TABLE IF EXISTS {table}')
        db.execute('RELEASE entity_rollback')
    except BaseException:
        db.execute('ROLLBACK TO entity_rollback')
        db.execute('RELEASE entity_rollback')
        raise
