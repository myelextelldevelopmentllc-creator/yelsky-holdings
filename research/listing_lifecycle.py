"""Reviewed listing lifecycle event history over legacy listing slots.

An exchange-directory snapshot is only an observation. This ledger records
explicitly evidenced lifecycle events and never infers delisting from absence.
It returns event history rather than choosing one source's latest status.
"""
from __future__ import annotations

from .reviewed_temporal import register_utc_key, utc_key

import hashlib
import json
import sqlite3
from datetime import datetime, timezone
from uuid import NAMESPACE_URL, UUID, uuid5


DDL = (
    "CREATE TABLE IF NOT EXISTS listing_lifecycle_observations ("
    "observation_id TEXT PRIMARY KEY, event_id TEXT NOT NULL, lifecycle_id TEXT NOT NULL, "
    "security_id INTEGER NOT NULL REFERENCES securities(security_id), "
    "event_type TEXT NOT NULL CHECK(event_type IN ('listed','suspended','resumed','delisted','cancelled')), "
    "effective_at TEXT NOT NULL, public_available_at TEXT NOT NULL, first_known_at TEXT NOT NULL, "
    "observed_at TEXT NOT NULL, revision_key TEXT NOT NULL, source TEXT NOT NULL, "
    "source_record_id TEXT NOT NULL, evidence_url TEXT NOT NULL, reviewer TEXT NOT NULL, "
    "reviewed_at TEXT NOT NULL, review_note TEXT NOT NULL, "
    "UNIQUE(event_id,revision_key))",
    "CREATE INDEX IF NOT EXISTS idx_listing_lifecycle_lookup ON "
    "listing_lifecycle_observations(security_id,effective_at,public_available_at,first_known_at)",
    "CREATE INDEX IF NOT EXISTS idx_listing_lifecycle_source ON "
    "listing_lifecycle_observations(source,source_record_id,observed_at)",
)


def _timestamp(value: str, field: str) -> str:
    try:
        parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
    except (AttributeError, TypeError, ValueError) as exc:
        raise ValueError(f'{field}_invalid') from exc
    if parsed.tzinfo is None:
        raise ValueError(f'{field}_timezone_required')
    return parsed.astimezone(timezone.utc).isoformat()


def migrate(db: sqlite3.Connection) -> int:
    """Create the additive lifecycle ledger in a caller-safe savepoint."""
    db.execute('SAVEPOINT listing_lifecycle_migration')
    try:
        for statement in DDL:
            db.execute(statement)
        count = db.execute('SELECT COUNT(*) FROM listing_lifecycle_observations').fetchone()[0]
        db.execute('RELEASE listing_lifecycle_migration')
        return count
    except BaseException:
        db.execute('ROLLBACK TO listing_lifecycle_migration')
        db.execute('RELEASE listing_lifecycle_migration')
        raise


def rollback(db: sqlite3.Connection) -> None:
    """Drop only lifecycle pilot objects and keep legacy listing history."""
    db.execute('SAVEPOINT listing_lifecycle_rollback')
    try:
        db.execute('DROP TABLE IF EXISTS listing_lifecycle_observations')
        db.execute('RELEASE listing_lifecycle_rollback')
    except BaseException:
        db.execute('ROLLBACK TO listing_lifecycle_rollback')
        db.execute('RELEASE listing_lifecycle_rollback')
        raise


def record_event(db: sqlite3.Connection, *, lifecycle_id: str, security_id: int,
                 event_type: str, effective_at: str, public_available_at: str,
                 first_known_at: str, observed_at: str, source: str,
                 source_record_id: str, evidence_url: str, reviewer: str,
                 reviewed_at: str, review_note: str) -> str:
    """Append a reviewed lifecycle event; revisions remain separately queryable."""
    allowed = {'listed','suspended','resumed','delisted','cancelled'}
    if event_type not in allowed:
        raise ValueError('event_type_invalid')
    try:
        lifecycle_id = str(UUID(lifecycle_id))
    except (ValueError, TypeError, AttributeError) as exc:
        raise ValueError('lifecycle_id_invalid') from exc
    for value, field in ((source, 'source'), (source_record_id, 'source_record_id'),
                         (reviewer, 'reviewer'), (review_note, 'review_note')):
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f'{field}_required')
    if not isinstance(evidence_url, str) or not evidence_url.startswith('https://') or any(
            char.isspace() or ord(char) < 32 for char in evidence_url):
        raise ValueError('evidence_url_https_required')
    effective = _timestamp(effective_at, 'effective_at')
    public = _timestamp(public_available_at, 'public_available_at')
    known = _timestamp(first_known_at, 'first_known_at')
    observed = _timestamp(observed_at, 'observed_at')
    reviewed = _timestamp(reviewed_at, 'reviewed_at')
    source, source_record_id = source.strip(), source_record_id.strip()
    reviewer, review_note = reviewer.strip(), review_note.strip()
    event_id = str(uuid5(NAMESPACE_URL, json.dumps(
        ['listing_lifecycle_event', lifecycle_id, source, source_record_id], separators=(',', ':'))))
    payload = [event_type, effective, public, known, observed, evidence_url, reviewer, reviewed, review_note]
    revision = hashlib.sha256(json.dumps(payload, separators=(',', ':'), ensure_ascii=True).encode()).hexdigest()
    observation_id = str(uuid5(NAMESPACE_URL, f'{event_id}/{revision}'))
    values = (observation_id, event_id, lifecycle_id, int(security_id), event_type, effective,
              public, known, observed, revision, source, source_record_id, evidence_url,
              reviewer, reviewed, review_note)
    db.execute('SAVEPOINT listing_lifecycle_insert')
    try:
        db.execute('INSERT OR IGNORE INTO listing_lifecycle_observations VALUES (' +
                   ','.join('?' for _ in values) + ')', values)
        row = db.execute('SELECT * FROM listing_lifecycle_observations WHERE observation_id=?',
                         (observation_id,)).fetchone()
        if row is None or tuple(row) != values:
            raise ValueError('observation_id_conflict')
        db.execute('RELEASE listing_lifecycle_insert')
        return observation_id
    except BaseException:
        db.execute('ROLLBACK TO listing_lifecycle_insert')
        db.execute('RELEASE listing_lifecycle_insert')
        raise


def events_as_of(db: sqlite3.Connection, *, as_of_public: str, as_of_known: str,
                 as_of_valid: str, security_id: int | None = None) -> list[dict]:
    """Return event observations under independent public, known, and valid cutoffs.

    All qualifying source revisions are returned. Conflicting sources and
    corrected records are not collapsed into a single current listing status.
    """
    register_utc_key(db)
    public = utc_key(_timestamp(as_of_public, 'as_of_public'))
    known = utc_key(_timestamp(as_of_known, 'as_of_known'))
    valid = utc_key(_timestamp(as_of_valid, 'as_of_valid'))
    query = ('SELECT l.*,s.ticker,s.exchange FROM listing_lifecycle_observations l '
             'JOIN securities s USING(security_id) WHERE yelsky_review_utc(l.public_available_at)<=? '
             'AND yelsky_review_utc(l.first_known_at)<=? AND yelsky_review_utc(l.effective_at)<=? AND yelsky_review_utc(l.public_available_at)<=yelsky_review_utc(l.first_known_at) AND yelsky_review_utc(l.first_known_at)<=yelsky_review_utc(l.observed_at) AND yelsky_review_utc(l.observed_at)<=yelsky_review_utc(l.reviewed_at) AND yelsky_review_utc(l.reviewed_at)<=? ')
    params: list = [public, known, valid, known]
    if security_id is not None:
        query += ' AND l.security_id=?'
        params.append(int(security_id))
    rows = db.execute(query + ' ORDER BY l.effective_at,l.source,l.revision_key', params).fetchall()
    return [dict(row) for row in rows]
