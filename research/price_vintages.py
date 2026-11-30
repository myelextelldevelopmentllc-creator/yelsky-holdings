"""Offline append-only unadjusted close observations; no provider or legacy import.

Explicit source revisions, exact scopes and independently bounded cutoffs.
A conflicting eligible revision is never silently selected.
"""
from __future__ import annotations

from contextlib import contextmanager
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
import hashlib
import json
import re
import sqlite3
from urllib.parse import urlsplit


@contextmanager
def _atomic(db, name):
    db.execute("SAVEPOINT " + name)
    try:
        yield
    except BaseException:
        db.execute("ROLLBACK TO " + name)
        db.execute("RELEASE " + name)
        raise
    else:
        db.execute("RELEASE " + name)


def migrate(db: sqlite3.Connection) -> int:
    with _atomic(db, "price_vintages_migrate"):
        db.execute("""CREATE TABLE IF NOT EXISTS raw_close_observations (
            observation_id TEXT PRIMARY KEY,
            security_id INTEGER NOT NULL REFERENCES securities(security_id),
            source TEXT NOT NULL, series_key TEXT NOT NULL, record_id TEXT NOT NULL,
            revision_key TEXT NOT NULL, price_date TEXT NOT NULL, currency TEXT NOT NULL,
            close_at TEXT NOT NULL, raw_close TEXT NOT NULL,
            public_available_at TEXT NOT NULL, first_known_at TEXT NOT NULL,
            observed_at TEXT NOT NULL, evidence_url TEXT NOT NULL,
            source_payload_sha256 TEXT,
            public_utc TEXT NOT NULL, known_utc TEXT NOT NULL, observed_utc TEXT NOT NULL,
            UNIQUE(security_id, source, series_key, price_date, currency, revision_key))""")
        db.execute("""CREATE INDEX IF NOT EXISTS idx_raw_close_cutoffs
            ON raw_close_observations(security_id, source, series_key, price_date,
                currency, public_utc, known_utc, observed_utc)""")
        for operation in ("UPDATE", "DELETE"):
            db.execute(f"""CREATE TRIGGER IF NOT EXISTS raw_close_no_{operation.lower()}
                BEFORE {operation} ON raw_close_observations
                BEGIN SELECT RAISE(ABORT, 'raw_close_append_only'); END""")
        # Prevent INSERT OR REPLACE from bypassing immutability without recursive triggers.
        db.execute("""CREATE TRIGGER IF NOT EXISTS raw_close_no_replace
            BEFORE INSERT ON raw_close_observations
            WHEN EXISTS (SELECT 1 FROM raw_close_observations
                WHERE observation_id=NEW.observation_id OR
                (security_id=NEW.security_id AND source=NEW.source
                 AND series_key=NEW.series_key AND price_date=NEW.price_date
                 AND currency=NEW.currency AND revision_key=NEW.revision_key))
            BEGIN SELECT RAISE(ABORT, 'raw_close_append_only'); END""")
        return db.execute("SELECT COUNT(*) FROM raw_close_observations").fetchone()[0]


def rollback(db: sqlite3.Connection) -> None:
    """Drop only this pilot's table and its attached triggers/indexes."""
    with _atomic(db, "price_vintages_rollback"):
        db.execute("DROP TABLE IF EXISTS raw_close_observations")


def _text(value, name):
    if not isinstance(value, str) or not value or value != value.strip() or any(ord(c) < 32 for c in value):
        raise ValueError(name + "_invalid")
    return value


def _time(value, name):
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.utcoffset() is None:
            raise ValueError()
        return dt
    except (TypeError, AttributeError, ValueError, OverflowError) as exc:
        raise ValueError(name + "_invalid") from exc


def _utc(dt):
    return dt.astimezone(timezone.utc).isoformat(timespec="microseconds")


def _date(value):
    try:
        if date.fromisoformat(value).isoformat() != value:
            raise ValueError()
        return value
    except (TypeError, ValueError) as exc:
        raise ValueError("price_date_invalid") from exc


def _currency(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Z]{3}", value):
        raise ValueError("currency_invalid")
    return value


def _number(value):
    if not isinstance(value, str) or len(value) > 100 or not re.fullmatch(r"[+]?[0-9]+(?:\.[0-9]+)?", value):
        raise ValueError("raw_close_invalid")
    try:
        d = Decimal(value)
        if not d.is_finite() or d <= 0:
            raise ValueError()
    except (ValueError, InvalidOperation) as exc:
        raise ValueError("raw_close_invalid") from exc
    return value


def _url(value):
    value = _text(value, "evidence_url")
    parts = urlsplit(value)
    if parts.scheme != "https" or not parts.hostname or parts.username is not None or parts.password is not None or any(c.isspace() for c in value):
        raise ValueError("evidence_url_invalid")
    return value


def _rows(db, sql, params=()):
    cursor = db.execute(sql, params)
    names = [column[0] for column in cursor.description]
    return [dict(zip(names, row)) for row in cursor]


def _scope(security_id, source, series_key, price_date, currency):
    if isinstance(security_id, bool) or not isinstance(security_id, int) or security_id <= 0:
        raise ValueError("security_id_invalid")
    return dict(security_id=security_id, source=_text(source,"source"),
                series_key=_text(series_key,"series_key"), price_date=_date(price_date),
                currency=_currency(currency))


def record_close(db: sqlite3.Connection, *, security_id: int, source: str,
                 series_key: str, record_id: str, revision_key: str, price_date: str,
                 currency: str, close_at: str, raw_close: str, policy: str,
                 public_available_at: str, first_known_at: str, observed_at: str,
                 evidence_url: str, source_payload_sha256: str | None = None) -> str:
    """Append one exact revision; replays must preserve original metadata and value."""
    if policy != "unadjusted":
        raise ValueError("unadjusted_close_required")
    scope = _scope(security_id,source,series_key,price_date,currency)
    if db.execute("SELECT 1 FROM securities WHERE security_id=?", (security_id,)).fetchone() is None:
        raise ValueError("listing_required")
    close = _time(close_at,"close_at")
    public = _time(public_available_at,"public_available_at")
    known = _time(first_known_at,"first_known_at")
    observed = _time(observed_at,"observed_at")
    if close.date().isoformat() != price_date or not close <= public <= known <= observed:
        raise ValueError("price_timestamp_order_invalid")
    if source_payload_sha256 is not None and (not isinstance(source_payload_sha256,str) or
            not re.fullmatch(r"[0-9a-f]{64}",source_payload_sha256)):
        raise ValueError("source_payload_sha256_invalid")
    values = dict(**scope, record_id=_text(record_id,"record_id"),
                  revision_key=_text(revision_key,"revision_key"), close_at=close_at,
                  raw_close=_number(raw_close), public_available_at=public_available_at,
                  first_known_at=first_known_at, observed_at=observed_at,
                  evidence_url=_url(evidence_url), source_payload_sha256=source_payload_sha256,
                  public_utc=_utc(public), known_utc=_utc(known), observed_utc=_utc(observed))
    identifier = hashlib.sha256(json.dumps(values,sort_keys=True,separators=(",",":"),ensure_ascii=True).encode()).hexdigest()
    values = dict(observation_id=identifier, **values)
    with _atomic(db,"price_vintages_insert"):
        existing = _rows(db,"SELECT * FROM raw_close_observations WHERE " +
                         " AND ".join(k+"=?" for k in scope) + " AND revision_key=?",
                         (*scope.values(),revision_key))
        if existing:
            if existing != [values]:
                raise ValueError("revision_content_conflict")
        else:
            columns = ",".join(values)
            marks = ",".join("?" for _ in values)
            db.execute(f"INSERT INTO raw_close_observations ({columns}) VALUES ({marks})",tuple(values.values()))
    return identifier


def closes_as_of(db: sqlite3.Connection, *, security_id: int, source: str,
                 series_key: str, price_date: str, currency: str,
                 as_of_public: str, as_of_known: str) -> list[dict]:
    """All eligible revisions of one exact close. No cross-series or date fallback."""
    scope = _scope(security_id,source,series_key,price_date,currency)
    public = _utc(_time(as_of_public,"as_of_public"))
    known = _utc(_time(as_of_known,"as_of_known"))
    return _rows(db,"SELECT * FROM raw_close_observations WHERE " +
                 " AND ".join(k+"=?" for k in scope) +
                 " AND public_utc<=? AND known_utc<=? AND observed_utc<=? ORDER BY observation_id",
                 (*scope.values(),public,known,known))


def resolve_close(db: sqlite3.Connection, *, observation_id: str | None = None, **query) -> dict:
    """Require a unique eligible revision or explicitly pin an eligible ID."""
    rows = closes_as_of(db,**query)
    if observation_id is not None:
        _text(observation_id,"observation_id")
        rows = [row for row in rows if row["observation_id"] == observation_id]
    status = "missing" if not rows else ("resolved" if len(rows)==1 else "ambiguous")
    return {"status":status,"observation":rows[0] if status=="resolved" else None,
            "candidate_ids":[row["observation_id"] for row in rows]}


def reconstruction_price(observation: dict) -> dict:
    """Adapter for existing reconstruction inputs; caller retains revision ID separately."""
    keys = ("security_id","source","record_id","currency","price_date","close_at",
            "raw_close","public_available_at","first_known_at","observed_at","evidence_url")
    return {**{key:observation[key] for key in keys},"policy":"unadjusted"}
