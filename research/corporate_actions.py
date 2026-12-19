"""Evidence-backed, version-preserving corporate-action ledger.

This is a storage and query pilot only. It does not adjust prices or infer that
two source records describe the same event. A security_id is the existing
YELSKY listing key; instrument-level links can be added after instrument
identity is merged and reviewed.
"""
from __future__ import annotations

from .reviewed_temporal import register_utc_key, utc_key

import hashlib
import json
import sqlite3
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from uuid import NAMESPACE_URL, uuid5


DDL = (
    "CREATE TABLE IF NOT EXISTS corporate_action_observations ("
    "observation_id TEXT PRIMARY KEY, action_id TEXT NOT NULL, "
    "security_id INTEGER NOT NULL REFERENCES securities(security_id), "
    "action_type TEXT NOT NULL CHECK(action_type IN "
    "('split','cash_dividend','stock_dividend','merger','spin_off','rights','tender','capital_change','other')), "
    "announcement_date TEXT, ex_date TEXT, record_date TEXT, pay_date TEXT, effective_date TEXT, "
    "ratio_numerator TEXT, ratio_denominator TEXT, cash_amount TEXT, currency TEXT, "
    "public_available_at TEXT NOT NULL, first_known_at TEXT NOT NULL, observed_at TEXT NOT NULL, "
    "revision_key TEXT NOT NULL, source TEXT NOT NULL, source_record_id TEXT NOT NULL, "
    "evidence_url TEXT NOT NULL, reviewer TEXT NOT NULL, reviewed_at TEXT NOT NULL, review_note TEXT NOT NULL, "
    "CHECK(announcement_date IS NULL OR length(announcement_date)=10), "
    "CHECK(ex_date IS NULL OR length(ex_date)=10), "
    "CHECK(record_date IS NULL OR length(record_date)=10), "
    "CHECK(pay_date IS NULL OR length(pay_date)=10), "
    "CHECK(effective_date IS NULL OR length(effective_date)=10), "
    "UNIQUE(action_id,revision_key))",
    "CREATE INDEX IF NOT EXISTS idx_corporate_action_asof ON "
    "corporate_action_observations(security_id,public_available_at,first_known_at,effective_date)",
    "CREATE INDEX IF NOT EXISTS idx_corporate_action_source ON "
    "corporate_action_observations(source,source_record_id,observed_at)",
)


def migrate(db: sqlite3.Connection) -> int:
    """Create the additive ledger inside a savepoint; retain all legacy rows."""
    db.execute("SAVEPOINT corporate_actions_migration")
    try:
        for statement in DDL:
            db.execute(statement)
        count = db.execute("SELECT COUNT(*) FROM corporate_action_observations").fetchone()[0]
        db.execute("RELEASE corporate_actions_migration")
        return count
    except BaseException:
        db.execute("ROLLBACK TO corporate_actions_migration")
        db.execute("RELEASE corporate_actions_migration")
        raise


def rollback(db: sqlite3.Connection) -> None:
    """Remove only pilot-owned tables and preserve caller transaction state."""
    db.execute("SAVEPOINT corporate_actions_rollback")
    try:
        db.execute("DROP TABLE IF EXISTS corporate_action_observations")
        db.execute("RELEASE corporate_actions_rollback")
    except BaseException:
        db.execute("ROLLBACK TO corporate_actions_rollback")
        db.execute("RELEASE corporate_actions_rollback")
        raise


def _timestamp(value: str, name: str) -> str:
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (AttributeError, TypeError, ValueError) as exc:
        raise ValueError(f"{name}_invalid") from exc
    if parsed.tzinfo is None:
        raise ValueError(f"{name}_timezone_required")
    return parsed.astimezone(timezone.utc).isoformat()


def _date(value: str | None, name: str) -> str | None:
    if value is None or value == "":
        return None
    try:
        parsed = date.fromisoformat(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"{name}_invalid") from exc
    if parsed.isoformat() != value:
        raise ValueError(f"{name}_invalid")
    return value


def _decimal(value: str | int | float | Decimal | None, name: str, *, positive: bool = False) -> str | None:
    if value is None or value == "":
        return None
    try:
        parsed = Decimal(str(value))
    except (InvalidOperation, ValueError) as exc:
        raise ValueError(f"{name}_invalid") from exc
    if not parsed.is_finite() or (positive and parsed <= 0):
        raise ValueError(f"{name}_invalid")
    # Decimal.normalize() rounds in the ambient context before hashing.
    # Canonicalize the exact coefficient instead, retaining legacy signed zero.
    sign, digits, exponent = parsed.as_tuple()
    if parsed.is_zero():
        return "-0" if sign else "0"
    end = len(digits)
    while digits[end - 1] == 0:
        end -= 1
        exponent += 1
    # Match the retained-return reader's existing 100-character bound before
    # expanding exponent notation (which could otherwise allocate huge strings).
    point = end + exponent
    length = (point if exponent >= 0 else end + 1 if point > 0 else 2 - exponent) + sign
    if length > 100:
        raise ValueError(f"{name}_invalid")
    return format(Decimal((sign, digits[:end], exponent)), "f")


def record_observation(db: sqlite3.Connection, *, security_id: int, action_type: str,
                       public_available_at: str, first_known_at: str, observed_at: str,
                       source: str, source_record_id: str, evidence_url: str,
                       reviewer: str, reviewed_at: str, review_note: str,
                       announcement_date: str | None = None, ex_date: str | None = None,
                       record_date: str | None = None, pay_date: str | None = None,
                       effective_date: str | None = None,
                       ratio_numerator: str | int | float | Decimal | None = None,
                       ratio_denominator: str | int | float | Decimal | None = None,
                       cash_amount: str | int | float | Decimal | None = None,
                       currency: str | None = None) -> str:
    """Append one reviewed source revision; never overwrite prior observations."""
    allowed = {'split','cash_dividend','stock_dividend','merger','spin_off','rights','tender','capital_change','other'}
    if action_type not in allowed:
        raise ValueError("action_type_invalid")
    for value, name in ((source, 'source'), (source_record_id, 'source_record_id'),
                        (reviewer, 'reviewer'), (review_note, 'review_note')):
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"{name}_required")
    if not isinstance(evidence_url, str) or not evidence_url.startswith("https://") or any(
            ch.isspace() or ord(ch) < 32 for ch in evidence_url):
        raise ValueError("evidence_url_https_required")
    currency_value = currency.strip().upper() if isinstance(currency, str) and currency.strip() else None
    if currency_value is not None and (len(currency_value) != 3 or not currency_value.isalpha()):
        raise ValueError("currency_invalid")
    numerator = _decimal(ratio_numerator, 'ratio_numerator', positive=True)
    denominator = _decimal(ratio_denominator, 'ratio_denominator', positive=True)
    amount = _decimal(cash_amount, 'cash_amount')
    dates = tuple(_date(value, name) for value, name in (
        (announcement_date, 'announcement_date'), (ex_date, 'ex_date'),
        (record_date, 'record_date'), (pay_date, 'pay_date'), (effective_date, 'effective_date')))
    public = _timestamp(public_available_at, 'public_available_at')
    known = _timestamp(first_known_at, 'first_known_at')
    observed = _timestamp(observed_at, 'observed_at')
    reviewed = _timestamp(reviewed_at, 'reviewed_at')
    if action_type == 'split' and (numerator is None or denominator is None):
        raise ValueError("split_ratio_required")
    if action_type == 'cash_dividend' and (amount is None or currency_value is None):
        raise ValueError("cash_dividend_amount_and_currency_required")
    action_seed = json.dumps([int(security_id), source.strip(), source_record_id.strip()], separators=(',', ':'))
    action_id = str(uuid5(NAMESPACE_URL, 'https://yelsky.local/corporate-action/' + action_seed))
    payload = [action_type, *dates, numerator, denominator, amount, currency_value, public, known,
               observed, evidence_url, reviewer.strip(), reviewed, review_note.strip()]
    revision = hashlib.sha256(json.dumps(payload, separators=(',', ':'), ensure_ascii=True).encode()).hexdigest()
    observation_id = str(uuid5(NAMESPACE_URL, f'https://yelsky.local/corporate-action-observation/{action_id}/{revision}'))
    db.execute("SAVEPOINT corporate_action_insert")
    try:
        values = (observation_id, action_id, int(security_id), action_type, *dates,
                  numerator, denominator, amount, currency_value, public, known, observed,
                  revision, source.strip(), source_record_id.strip(), evidence_url,
                  reviewer.strip(), reviewed, review_note.strip())
        db.execute("INSERT OR IGNORE INTO corporate_action_observations VALUES (" + ",".join("?" for _ in values) + ")", values)
        row = db.execute("SELECT * FROM corporate_action_observations WHERE observation_id=?", (observation_id,)).fetchone()
        if row is None or tuple(row) != values:
            raise ValueError("observation_id_conflict")
        db.execute("RELEASE corporate_action_insert")
        return observation_id
    except BaseException:
        db.execute("ROLLBACK TO corporate_action_insert")
        db.execute("RELEASE corporate_action_insert")
        raise


def observations_as_of(db: sqlite3.Connection, *, as_of_public: str, as_of_known: str,
                       security_id: int | None = None, action_type: str | None = None) -> list[dict]:
    """Return every qualifying revision; callers must handle source conflicts."""
    register_utc_key(db)
    public = utc_key(_timestamp(as_of_public, 'as_of_public'))
    known = utc_key(_timestamp(as_of_known, 'as_of_known'))
    query = ("SELECT * FROM corporate_action_observations "
             "WHERE yelsky_review_utc(public_available_at)<=? AND yelsky_review_utc(first_known_at)<=? AND yelsky_review_utc(public_available_at)<=yelsky_review_utc(first_known_at) AND yelsky_review_utc(first_known_at)<=yelsky_review_utc(observed_at) AND yelsky_review_utc(observed_at)<=yelsky_review_utc(reviewed_at) AND yelsky_review_utc(reviewed_at)<=? ")
    params: list = [public, known, known]
    if security_id is not None:
        query += " AND security_id=?"
        params.append(int(security_id))
    if action_type is not None:
        query += " AND action_type=?"
        params.append(action_type)
    query += " ORDER BY security_id,COALESCE(effective_date,ex_date,announcement_date),source,revision_key"
    rows = db.execute(query, params).fetchall()
    return [{key: row[key] for key in row.keys()} for row in rows]


def observations_for_instrument(db: sqlite3.Connection, instrument_id: str, *,
                                as_of_public: str, as_of_known: str,
                                as_of_valid: str) -> list[dict]:
    """Resolve listing-keyed actions through explicit reviewed instrument links.

    Public availability, local knowledge, and listing-link validity use separate
    cutoffs. Rows are not deduplicated across listings or conflicting links.
    Requires both the corporate-action and canonical-entity pilot migrations.
    """
    register_utc_key(db)
    public = utc_key(_timestamp(as_of_public, 'as_of_public'))
    known = utc_key(_timestamp(as_of_known, 'as_of_known'))
    valid = utc_key(_timestamp(as_of_valid, 'as_of_valid'))
    query = ('SELECT c.*,a.instrument_id,a.assignment_id AS instrument_link_id,a.valid_from AS link_valid_from,'
        'a.valid_until AS link_valid_until,a.evidence_url AS link_evidence_url,'
        'a.source AS link_source,a.reviewer AS link_reviewer,i.instrument_type '
        'FROM corporate_action_observations c '
        'JOIN instrument_listing_assignments a USING(security_id) '
        'JOIN instrument_registry i USING(instrument_id) '
        'WHERE a.instrument_id=? AND yelsky_review_utc(i.created_at)<=? '
        'AND yelsky_review_utc(c.public_available_at)<=? '
        'AND yelsky_review_utc(c.first_known_at)<=? '
        'AND yelsky_review_utc(c.public_available_at)<=yelsky_review_utc(c.first_known_at) '
        'AND yelsky_review_utc(c.first_known_at)<=yelsky_review_utc(c.observed_at) '
        'AND yelsky_review_utc(c.observed_at)<=yelsky_review_utc(c.reviewed_at) '
        'AND yelsky_review_utc(c.reviewed_at)<=? '
        'AND yelsky_review_utc(a.public_available_at)<=? '
        'AND yelsky_review_utc(a.first_known_at)<=? '
        'AND yelsky_review_utc(a.public_available_at)<=yelsky_review_utc(a.first_known_at) '
        'AND yelsky_review_utc(a.first_known_at)<=yelsky_review_utc(a.reviewed_at) '
        'AND yelsky_review_utc(a.reviewed_at)<=? '
        "AND ((a.valid_from_status='open') OR (a.valid_from_status='known' AND yelsky_review_utc(a.valid_from)<=?)) "
        "AND ((a.valid_until_status='open') OR (a.valid_until_status='known' AND yelsky_review_utc(a.valid_until)>?))")
    params = (instrument_id, known, public, known, known, public, known, known, valid, valid)
    rows = db.execute(query + ' ORDER BY c.security_id,c.action_id,c.revision_key,a.assignment_id', params).fetchall()
    return [dict(row) for row in rows]
