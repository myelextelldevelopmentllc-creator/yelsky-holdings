"""Additive identity pilot for existing SEC issuers and exchange listings.

Identifiers describe observed associations, not verified instrument equivalence.
All writes use a savepoint so callers retain transaction ownership.
"""
from __future__ import annotations

from .reviewed_temporal import register_utc_key, utc_key

import sqlite3
from datetime import datetime, timezone
from uuid import NAMESPACE_URL, UUID, uuid4, uuid5

from .database import utcnow

TABLES = (
    "entity_registry",
    "entity_identifiers",
    "entity_issuer_links",
    "entity_listing_links",
    "instrument_registry",
    "instrument_identifier_assignments",
    "listing_identifier_assignments",
    "instrument_listing_assignments",
    "instrument_issuer_assignments",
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
    "CREATE TABLE IF NOT EXISTS instrument_registry ("
    "instrument_id TEXT PRIMARY KEY, "
    "instrument_type TEXT NOT NULL CHECK(instrument_type IN "
    "('equity_share','depositary_receipt','preferred_share','fund_unit','bond','option','future','other')), "
    "created_at TEXT NOT NULL, evidence_url TEXT NOT NULL, reviewer TEXT NOT NULL, "
    "review_note TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS instrument_identifier_assignments ("
    "assignment_id TEXT PRIMARY KEY, instrument_id TEXT NOT NULL REFERENCES instrument_registry(instrument_id), "
    "scheme TEXT NOT NULL CHECK(scheme IN ('ISIN','FIGI')), value TEXT NOT NULL, "
    "identifier_level TEXT NOT NULL CHECK(identifier_level IN ('instrument','share_class','composite')), "
    "scope TEXT NOT NULL, valid_from TEXT, valid_until TEXT, "
    "valid_from_status TEXT NOT NULL CHECK(valid_from_status IN ('known','open','unknown')), "
    "valid_until_status TEXT NOT NULL CHECK(valid_until_status IN ('known','open','unknown')), "
    "public_available_at TEXT NOT NULL, "
    "first_known_at TEXT NOT NULL, source TEXT NOT NULL, evidence_url TEXT NOT NULL, "
    "reviewer TEXT NOT NULL, reviewed_at TEXT NOT NULL, review_note TEXT NOT NULL, "
    "CHECK(scheme <> 'ISIN' OR identifier_level='instrument'), "
    "CHECK(valid_from IS NULL OR valid_until IS NULL OR valid_from < valid_until), "
    "UNIQUE(instrument_id,scheme,value,identifier_level,scope,valid_from,valid_until,first_known_at,source))",
    "CREATE INDEX IF NOT EXISTS idx_instrument_identifier_lookup ON "
    "instrument_identifier_assignments(scheme,value,identifier_level,scope,public_available_at,first_known_at)",
    "CREATE TABLE IF NOT EXISTS listing_identifier_assignments ("
    "assignment_id TEXT PRIMARY KEY, security_id INTEGER NOT NULL REFERENCES securities(security_id), "
    "scheme TEXT NOT NULL CHECK(scheme='FIGI'), value TEXT NOT NULL, identifier_level TEXT NOT NULL DEFAULT 'listing' "
    "CHECK(identifier_level='listing'), scope TEXT NOT NULL, valid_from TEXT, valid_until TEXT, "
    "valid_from_status TEXT NOT NULL CHECK(valid_from_status IN ('known','open','unknown')), "
    "valid_until_status TEXT NOT NULL CHECK(valid_until_status IN ('known','open','unknown')), "
    "public_available_at TEXT NOT NULL, first_known_at TEXT NOT NULL, source TEXT NOT NULL, "
    "evidence_url TEXT NOT NULL, reviewer TEXT NOT NULL, reviewed_at TEXT NOT NULL, review_note TEXT NOT NULL, "
    "CHECK(valid_from IS NULL OR valid_until IS NULL OR valid_from < valid_until), "
    "UNIQUE(security_id,scheme,value,scope,valid_from,valid_until,first_known_at,source))",
    "CREATE INDEX IF NOT EXISTS idx_listing_identifier_lookup ON "
    "listing_identifier_assignments(scheme,value,scope,public_available_at,first_known_at)",
    "CREATE TABLE IF NOT EXISTS instrument_listing_assignments ("
    "assignment_id TEXT PRIMARY KEY, security_id INTEGER NOT NULL REFERENCES securities(security_id), "
    "instrument_id TEXT NOT NULL REFERENCES instrument_registry(instrument_id), valid_from TEXT, valid_until TEXT, "
    "valid_from_status TEXT NOT NULL CHECK(valid_from_status IN ('known','open','unknown')), "
    "valid_until_status TEXT NOT NULL CHECK(valid_until_status IN ('known','open','unknown')), "
    "public_available_at TEXT NOT NULL, first_known_at TEXT NOT NULL, source TEXT NOT NULL, "
    "evidence_url TEXT NOT NULL, reviewer TEXT NOT NULL, reviewed_at TEXT NOT NULL, review_note TEXT NOT NULL, "
    "CHECK(valid_from IS NULL OR valid_until IS NULL OR valid_from < valid_until), "
    "UNIQUE(security_id,instrument_id,valid_from,valid_until,first_known_at,source))",
    "CREATE INDEX IF NOT EXISTS idx_listing_instrument_lookup ON "
    "instrument_listing_assignments(security_id,public_available_at,first_known_at)",
    "CREATE TABLE IF NOT EXISTS instrument_issuer_assignments ("
    "assignment_id TEXT PRIMARY KEY, instrument_id TEXT NOT NULL REFERENCES instrument_registry(instrument_id), "
    "issuer_entity_id TEXT NOT NULL REFERENCES entity_registry(entity_id), valid_from TEXT, valid_until TEXT, "
    "valid_from_status TEXT NOT NULL CHECK(valid_from_status IN ('known','open','unknown')), "
    "valid_until_status TEXT NOT NULL CHECK(valid_until_status IN ('known','open','unknown')), "
    "public_available_at TEXT NOT NULL, first_known_at TEXT NOT NULL, source TEXT NOT NULL, "
    "evidence_url TEXT NOT NULL, reviewer TEXT NOT NULL, reviewed_at TEXT NOT NULL, review_note TEXT NOT NULL, "
    "CHECK(valid_from IS NULL OR valid_until IS NULL OR valid_from < valid_until), "
    "UNIQUE(instrument_id,issuer_entity_id,valid_from,valid_until,first_known_at,source))",
    "CREATE INDEX IF NOT EXISTS idx_instrument_issuer_lookup ON "
    "instrument_issuer_assignments(instrument_id,public_available_at,first_known_at)",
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
        # Migrations created before the boundary states used NULL for both
        # unknown and unbounded. Preserve that conservatively as unknown.
        for table in ('instrument_identifier_assignments','listing_identifier_assignments',
                      'instrument_listing_assignments','instrument_issuer_assignments'):
            columns = {row['name'] for row in db.execute(f'PRAGMA table_info({table})')}
            for column in ('valid_from_status','valid_until_status'):
                if column not in columns:
                    db.execute(f"ALTER TABLE {table} ADD COLUMN {column} TEXT NOT NULL DEFAULT 'unknown' "
                               "CHECK(" + column + " IN ('known','open','unknown'))")
            db.execute(f"UPDATE {table} SET valid_from_status='known' WHERE valid_from IS NOT NULL")
            db.execute(f"UPDATE {table} SET valid_until_status='known' WHERE valid_until IS NOT NULL")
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


def _timestamp(value: str | None, *, required: bool = False) -> str | None:
    if value is None:
        if required:
            raise ValueError('timestamp_required')
        return None
    try:
        parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
    except (AttributeError, TypeError, ValueError) as exc:
        raise ValueError('invalid_timestamp') from exc
    if parsed.tzinfo is None:
        raise ValueError('timezone_required')
    return parsed.astimezone(timezone.utc).isoformat()


def _evidence_metadata(*, source: str, evidence_url: str, reviewer: str,
                       reviewed_at: str, note: str) -> tuple[str, str, str, str]:
    if not isinstance(source, str) or not source.strip():
        raise ValueError('source_required')
    if not isinstance(evidence_url, str) or not evidence_url.startswith('https://') or any(
            c.isspace() or ord(c) < 32 for c in evidence_url):
        raise ValueError('https_evidence_required')
    if not isinstance(reviewer, str) or not reviewer.strip():
        raise ValueError('reviewer_required')
    if not isinstance(note, str) or not note.strip():
        raise ValueError('review_note_required')
    return source.strip(), evidence_url, reviewer.strip(), note.strip()


def _validate_interval(valid_from: str | None, valid_until: str | None,
                       valid_from_status: str | None = None,
                       valid_until_status: str | None = None) -> tuple[str | None, str | None, str, str]:
    start, end = _timestamp(valid_from), _timestamp(valid_until)
    if start is not None and end is not None and datetime.fromisoformat(start) >= datetime.fromisoformat(end):
        raise ValueError('invalid_interval')
    start_status = valid_from_status or ('known' if start is not None else 'unknown')
    end_status = valid_until_status or ('known' if end is not None else 'unknown')
    if start_status not in {'known','open','unknown'} or end_status not in {'known','open','unknown'}:
        raise ValueError('invalid_validity_status')
    if (start is not None) != (start_status == 'known') or (end is not None) != (end_status == 'known'):
        raise ValueError('validity_date_status_mismatch')
    return start, end, start_status, end_status


def create_instrument(db: sqlite3.Connection, *, instrument_type: str,
                      evidence_url: str, reviewer: str, note: str,
                      created_at: str | None = None, instrument_id: str | None = None) -> str:
    """Create a typed instrument identity; never infer it from a ticker or issuer row."""
    allowed = {'equity_share','depositary_receipt','preferred_share','fund_unit','bond','option','future','other'}
    if instrument_type not in allowed:
        raise ValueError('invalid_instrument_type')
    _source, evidence_url, reviewer, note = _evidence_metadata(
        source='identity_creation', evidence_url=evidence_url, reviewer=reviewer,
        reviewed_at=created_at or datetime.now(timezone.utc).isoformat(), note=note)
    created = _timestamp(created_at or datetime.now(timezone.utc).isoformat(), required=True)
    if instrument_id is None:
        instrument_id = str(uuid4())
    try:
        instrument_id = str(UUID(instrument_id))
    except (ValueError, TypeError, AttributeError) as exc:
        raise ValueError('invalid_instrument_id') from exc
    db.execute('SAVEPOINT instrument_create')
    try:
        db.execute('INSERT OR IGNORE INTO instrument_registry VALUES (?,?,?,?,?,?)',
                   (instrument_id, instrument_type, created, evidence_url, reviewer, note))
        row = db.execute('SELECT instrument_type,evidence_url,reviewer,review_note FROM instrument_registry '
                         'WHERE instrument_id=?', (instrument_id,)).fetchone()
        if tuple(row) != (instrument_type, evidence_url, reviewer, note):
            raise ValueError('instrument_id_conflict')
        db.execute('RELEASE instrument_create')
        return instrument_id
    except BaseException:
        db.execute('ROLLBACK TO instrument_create')
        db.execute('RELEASE instrument_create')
        raise


def _assignment_id(kind: str, *values: str | None) -> str:
    import json
    stable = json.dumps([kind, *values], ensure_ascii=True, separators=(',', ':'))
    return str(uuid5(NAMESPACE_URL, 'https://yelsky.local/canonical-assignment/' + stable))


def _insert_assignment(db: sqlite3.Connection, table: str, columns: tuple[str, ...], values: tuple) -> str:
    assignment_id = values[0]
    db.execute('SAVEPOINT canonical_assignment')
    try:
        placeholders = ','.join('?' for _ in columns)
        db.execute(f'INSERT OR IGNORE INTO {table} ({",".join(columns)}) VALUES ({placeholders})', values)
        row = db.execute(f'SELECT {",".join(columns[1:])} FROM {table} WHERE assignment_id=?',
                         (assignment_id,)).fetchone()
        if row is None or tuple(row) != values[1:]:
            raise ValueError('assignment_id_conflict')
        db.execute('RELEASE canonical_assignment')
        return assignment_id
    except BaseException:
        db.execute('ROLLBACK TO canonical_assignment')
        db.execute('RELEASE canonical_assignment')
        raise


def assign_instrument_identifier(db: sqlite3.Connection, *, instrument_id: str,
                                 scheme: str, value: str, level: str, scope: str,
                                 public_available_at: str, first_known_at: str,
                                 source: str, evidence_url: str, reviewer: str,
                                 reviewed_at: str, note: str,
                                 valid_from: str | None = None, valid_until: str | None = None,
                                 valid_from_status: str | None = None,
                                 valid_until_status: str | None = None) -> str:
    """Record a reviewed ISIN or non-listing FIGI assignment with separate time axes."""
    if scheme not in {'ISIN','FIGI'} or level not in {'instrument','share_class','composite'}:
        raise ValueError('invalid_identifier_level')
    if scheme == 'ISIN' and level != 'instrument':
        raise ValueError('isin_must_identify_instrument')
    if not isinstance(value, str) or not value.strip() or not isinstance(scope, str) or not scope.strip():
        raise ValueError('identifier_and_scope_required')
    source, evidence_url, reviewer, note = _evidence_metadata(
        source=source, evidence_url=evidence_url, reviewer=reviewer, reviewed_at=reviewed_at, note=note)
    public = _timestamp(public_available_at, required=True)
    known = _timestamp(first_known_at, required=True)
    reviewed = _timestamp(reviewed_at, required=True)
    start, end, start_status, end_status = _validate_interval(
        valid_from, valid_until, valid_from_status, valid_until_status)
    normalized = value.strip().upper()
    assignment_id = _assignment_id('instrument_identifier', instrument_id, scheme, normalized, level,
        scope.strip(), start, end, start_status, end_status, public, known, source, evidence_url, reviewer, reviewed, note)
    columns = ('assignment_id','instrument_id','scheme','value','identifier_level','scope','valid_from',
        'valid_until','valid_from_status','valid_until_status','public_available_at','first_known_at',
        'source','evidence_url','reviewer','reviewed_at','review_note')
    return _insert_assignment(db, 'instrument_identifier_assignments', columns,
        (assignment_id,instrument_id,scheme,normalized,level,scope.strip(),start,end,start_status,end_status,public,known,
         source,evidence_url,reviewer,reviewed,note))


def assign_listing_identifier(db: sqlite3.Connection, *, security_id: int, scheme: str,
                              value: str, scope: str, public_available_at: str,
                              first_known_at: str, source: str, evidence_url: str,
                              reviewer: str, reviewed_at: str, note: str,
                              valid_from: str | None = None, valid_until: str | None = None,
                              valid_from_status: str | None = None,
                              valid_until_status: str | None = None) -> str:
    """Record a listing-level FIGI; ticker/exchange observations are not promoted automatically."""
    if scheme != 'FIGI':
        raise ValueError('listing_identifier_must_be_figi')
    if not isinstance(value, str) or not value.strip() or not isinstance(scope, str) or not scope.strip():
        raise ValueError('identifier_and_scope_required')
    source, evidence_url, reviewer, note = _evidence_metadata(
        source=source, evidence_url=evidence_url, reviewer=reviewer, reviewed_at=reviewed_at, note=note)
    public = _timestamp(public_available_at, required=True)
    known = _timestamp(first_known_at, required=True)
    reviewed = _timestamp(reviewed_at, required=True)
    start, end, start_status, end_status = _validate_interval(
        valid_from, valid_until, valid_from_status, valid_until_status)
    normalized = value.strip().upper()
    assignment_id = _assignment_id('listing_identifier', str(security_id), scheme, normalized,
        scope.strip(), start, end, start_status, end_status, public, known, source, evidence_url, reviewer, reviewed, note)
    columns = ('assignment_id','security_id','scheme','value','identifier_level','scope','valid_from',
        'valid_until','valid_from_status','valid_until_status','public_available_at','first_known_at',
        'source','evidence_url','reviewer','reviewed_at','review_note')
    return _insert_assignment(db, 'listing_identifier_assignments', columns,
        (assignment_id,security_id,scheme,normalized,'listing',scope.strip(),start,end,start_status,end_status,public,known,
         source,evidence_url,reviewer,reviewed,note))


def link_listing_instrument(db: sqlite3.Connection, *, security_id: int, instrument_id: str,
                            public_available_at: str, first_known_at: str, source: str,
                            evidence_url: str, reviewer: str, reviewed_at: str, note: str,
                            valid_from: str | None = None, valid_until: str | None = None,
                            valid_from_status: str | None = None,
                            valid_until_status: str | None = None) -> str:
    """Confirm a listing-to-instrument relation only with explicit human evidence."""
    source, evidence_url, reviewer, note = _evidence_metadata(
        source=source, evidence_url=evidence_url, reviewer=reviewer, reviewed_at=reviewed_at, note=note)
    public = _timestamp(public_available_at, required=True)
    known = _timestamp(first_known_at, required=True)
    reviewed = _timestamp(reviewed_at, required=True)
    start, end, start_status, end_status = _validate_interval(
        valid_from, valid_until, valid_from_status, valid_until_status)
    assignment_id = _assignment_id('listing_instrument', str(security_id), instrument_id,
        start, end, start_status, end_status, public, known, source, evidence_url, reviewer, reviewed, note)
    columns = ('assignment_id','security_id','instrument_id','valid_from','valid_until',
        'valid_from_status','valid_until_status',
        'public_available_at','first_known_at','source','evidence_url','reviewer','reviewed_at','review_note')
    return _insert_assignment(db, 'instrument_listing_assignments', columns,
        (assignment_id,security_id,instrument_id,start,end,start_status,end_status,public,known,source,evidence_url,reviewer,reviewed,note))


def link_instrument_issuer(db: sqlite3.Connection, *, instrument_id: str, issuer_entity_id: str,
                           public_available_at: str, first_known_at: str, source: str,
                           evidence_url: str, reviewer: str, reviewed_at: str, note: str,
                           valid_from: str | None = None, valid_until: str | None = None,
                           valid_from_status: str | None = None,
                           valid_until_status: str | None = None) -> str:
    """Record a reviewed issuer relation without copying legacy CIK mappings."""
    source, evidence_url, reviewer, note = _evidence_metadata(
        source=source, evidence_url=evidence_url, reviewer=reviewer, reviewed_at=reviewed_at, note=note)
    public = _timestamp(public_available_at, required=True)
    known = _timestamp(first_known_at, required=True)
    reviewed = _timestamp(reviewed_at, required=True)
    start, end, start_status, end_status = _validate_interval(
        valid_from, valid_until, valid_from_status, valid_until_status)
    assignment_id = _assignment_id('instrument_issuer', instrument_id, issuer_entity_id,
        start, end, start_status, end_status, public, known, source, evidence_url, reviewer, reviewed, note)
    columns = ('assignment_id','instrument_id','issuer_entity_id','valid_from','valid_until',
        'valid_from_status','valid_until_status',
        'public_available_at','first_known_at','source','evidence_url','reviewer','reviewed_at','review_note')
    return _insert_assignment(db, 'instrument_issuer_assignments', columns,
        (assignment_id,instrument_id,issuer_entity_id,start,end,start_status,end_status,public,known,source,evidence_url,reviewer,reviewed,note))


def resolve_instrument_identifier(db: sqlite3.Connection, scheme: str, value: str, *,
                                  as_of_public: str, as_of_known: str, as_of_valid: str,
                                  level: str | None = None, scope: str | None = None) -> list[dict]:
    """Return reviewed matches at separate public, known, and validity cutoffs."""
    register_utc_key(db)
    public = utc_key(_timestamp(as_of_public, required=True))
    known = utc_key(_timestamp(as_of_known, required=True))
    valid = utc_key(_timestamp(as_of_valid, required=True))
    query = ('SELECT a.*,i.instrument_type FROM instrument_identifier_assignments a '
        'JOIN instrument_registry i USING(instrument_id) WHERE a.scheme=? AND a.value=? '
        'AND yelsky_review_utc(i.created_at)<=? '
        'AND yelsky_review_utc(a.public_available_at)<=? '
        'AND yelsky_review_utc(a.first_known_at)<=? '
        'AND yelsky_review_utc(a.public_available_at)<=yelsky_review_utc(a.first_known_at) '
        'AND yelsky_review_utc(a.first_known_at)<=yelsky_review_utc(a.reviewed_at) '
        'AND yelsky_review_utc(a.reviewed_at)<=? '
        "AND ((a.valid_from_status='open') OR (a.valid_from_status='known' AND yelsky_review_utc(a.valid_from)<=?)) "
        "AND ((a.valid_until_status='open') OR (a.valid_until_status='known' AND yelsky_review_utc(a.valid_until)>?))")
    params: list = [scheme, value.strip().upper(), known, public, known, known, valid, valid]
    if level is not None:
        query += ' AND a.identifier_level=?'; params.append(level)
    if scope is not None:
        query += ' AND a.scope=?'; params.append(scope)
    return [dict(row) for row in db.execute(query + ' ORDER BY a.assignment_id', params)]


def resolve_listing_identifier(db: sqlite3.Connection, scheme: str, value: str, *,
                               as_of_public: str, as_of_known: str, as_of_valid: str,
                               scope: str | None = None) -> list[dict]:
    register_utc_key(db)
    public = utc_key(_timestamp(as_of_public, required=True))
    known = utc_key(_timestamp(as_of_known, required=True))
    valid = utc_key(_timestamp(as_of_valid, required=True))
    query = ('SELECT a.*,s.ticker,s.exchange,s.cik FROM listing_identifier_assignments a '
        'JOIN securities s USING(security_id) WHERE a.scheme=? AND a.value=? '
        'AND yelsky_review_utc(a.public_available_at)<=? AND yelsky_review_utc(a.first_known_at)<=?  AND yelsky_review_utc(a.public_available_at)<=yelsky_review_utc(a.first_known_at) AND yelsky_review_utc(a.first_known_at)<=yelsky_review_utc(a.first_known_at) AND yelsky_review_utc(a.first_known_at)<=yelsky_review_utc(a.reviewed_at) AND yelsky_review_utc(a.reviewed_at)<=? '
        "AND ((a.valid_from_status='open') OR (a.valid_from_status='known' AND yelsky_review_utc(a.valid_from)<=?)) "
        "AND ((a.valid_until_status='open') OR (a.valid_until_status='known' AND yelsky_review_utc(a.valid_until)>?))")
    params: list = [scheme, value.strip().upper(), public, known, known, valid, valid]
    if scope is not None:
        query += ' AND a.scope=?'; params.append(scope)
    return [dict(row) for row in db.execute(query + ' ORDER BY a.assignment_id', params)]


def resolve_listing_instruments(db: sqlite3.Connection, security_id: int, *,
                                as_of_public: str, as_of_known: str, as_of_valid: str) -> list[dict]:
    """Return reviewed instrument matches without collapsing ambiguous listings."""
    register_utc_key(db)
    public = utc_key(_timestamp(as_of_public, required=True))
    known = utc_key(_timestamp(as_of_known, required=True))
    valid = utc_key(_timestamp(as_of_valid, required=True))
    query = ('SELECT a.*,i.instrument_type FROM instrument_listing_assignments a '
        'JOIN instrument_registry i USING(instrument_id) WHERE a.security_id=? '
        'AND yelsky_review_utc(i.created_at)<=? '
        'AND yelsky_review_utc(a.public_available_at)<=? '
        'AND yelsky_review_utc(a.first_known_at)<=? '
        'AND yelsky_review_utc(a.public_available_at)<=yelsky_review_utc(a.first_known_at) '
        'AND yelsky_review_utc(a.first_known_at)<=yelsky_review_utc(a.reviewed_at) '
        'AND yelsky_review_utc(a.reviewed_at)<=? '
        "AND ((a.valid_from_status='open') OR (a.valid_from_status='known' AND yelsky_review_utc(a.valid_from)<=?)) "
        "AND ((a.valid_until_status='open') OR (a.valid_until_status='known' AND yelsky_review_utc(a.valid_until)>?))")
    return [dict(row) for row in db.execute(query + ' ORDER BY a.assignment_id',
        (security_id,known,public,known,known,valid,valid))]


def resolve_instrument_issuers(db: sqlite3.Connection, instrument_id: str, *,
                               as_of_public: str, as_of_known: str, as_of_valid: str) -> list[dict]:
    """Return reviewed issuer links at separate public, known, and validity cutoffs."""
    register_utc_key(db)
    public = utc_key(_timestamp(as_of_public, required=True))
    known = utc_key(_timestamp(as_of_known, required=True))
    valid = utc_key(_timestamp(as_of_valid, required=True))
    query = ('SELECT a.*,l.cik,i.name AS issuer_name FROM instrument_issuer_assignments a '
        'JOIN instrument_registry r USING(instrument_id) '
        'JOIN entity_issuer_links l ON l.entity_id=a.issuer_entity_id '
        'JOIN issuers i ON i.cik=l.cik WHERE a.instrument_id=? '
        'AND yelsky_review_utc(r.created_at)<=? '
        'AND yelsky_review_utc(a.public_available_at)<=? '
        'AND yelsky_review_utc(a.first_known_at)<=? '
        'AND yelsky_review_utc(a.public_available_at)<=yelsky_review_utc(a.first_known_at) '
        'AND yelsky_review_utc(a.first_known_at)<=yelsky_review_utc(a.reviewed_at) '
        'AND yelsky_review_utc(a.reviewed_at)<=? '
        "AND ((a.valid_from_status='open') OR (a.valid_from_status='known' AND yelsky_review_utc(a.valid_from)<=?)) "
        "AND ((a.valid_until_status='open') OR (a.valid_until_status='known' AND yelsky_review_utc(a.valid_until)>?))")
    return [dict(row) for row in db.execute(query + ' ORDER BY a.assignment_id',
        (instrument_id,known,public,known,known,valid,valid))]

