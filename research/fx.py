"""Additive, point-in-time FX rate ledger and explicit conversion pilot.

The pilot stores manually supplied or fixture observations only. It does not
fetch a provider, infer reciprocal/cross rates, fill missing fixing dates, or
round converted amounts. A rate is always quote-currency units per one
base-currency unit.
"""
from __future__ import annotations

import sqlite3
from datetime import date, datetime, time, timezone
from decimal import Decimal, InvalidOperation, localcontext
from uuid import NAMESPACE_URL, uuid5


RATE_KINDS = {"reference_fixing", "market_quote", "executable_quote", "ppp"}

DDL = (
    "CREATE TABLE IF NOT EXISTS fx_rate_observations ("
    "observation_id TEXT PRIMARY KEY, fixing_date TEXT NOT NULL, fixing_at TEXT, source_fixing_at TEXT, "
    "rate_kind TEXT NOT NULL CHECK(rate_kind IN "
    "('reference_fixing','market_quote','executable_quote','ppp')), "
    "base_currency TEXT NOT NULL, quote_currency TEXT NOT NULL, "
    "units TEXT NOT NULL CHECK(units='quote_per_base'), "
    "rate TEXT NOT NULL, source_rate_value TEXT NOT NULL, "
    "source_base_currency TEXT NOT NULL, source_quote_currency TEXT NOT NULL, "
    "normalization_method TEXT NOT NULL CHECK(normalization_method='direct'), "
    "public_availability_precision TEXT NOT NULL CHECK(public_availability_precision IN "
    "('timestamp','date','unknown')), public_available_at TEXT, source_public_available_at TEXT, "
    "public_available_date TEXT, "
    "first_known_at TEXT NOT NULL, source TEXT NOT NULL, source_series_key TEXT NOT NULL, "
    "source_record_id TEXT NOT NULL, revision_key TEXT NOT NULL, evidence_url TEXT NOT NULL, "
    "source_payload_sha256 TEXT, "
    "CHECK(length(fixing_date)=10), "
    "CHECK(fixing_at IS NULL OR length(fixing_at)>10), "
    "CHECK(base_currency GLOB '[A-Z][A-Z][A-Z]' AND quote_currency GLOB '[A-Z][A-Z][A-Z]' "
    "AND base_currency<>quote_currency), "
    "CHECK(source_base_currency=base_currency AND source_quote_currency=quote_currency), "
    "CHECK((public_availability_precision='timestamp' AND public_available_at IS NOT NULL "
    "AND source_public_available_at IS NOT NULL AND public_available_date IS NULL) OR "
    "(public_availability_precision='date' AND public_available_at IS NULL "
    "AND source_public_available_at IS NULL AND public_available_date IS NOT NULL) OR "
    "(public_availability_precision='unknown' AND public_available_at IS NULL "
    "AND source_public_available_at IS NULL "
    "AND public_available_date IS NULL)), "
    "UNIQUE(source,source_series_key,fixing_date,base_currency,quote_currency,rate_kind,revision_key))",
    "CREATE INDEX IF NOT EXISTS idx_fx_asof ON fx_rate_observations "
    "(base_currency,quote_currency,fixing_date,rate_kind,first_known_at)",
    "CREATE INDEX IF NOT EXISTS idx_fx_source_revision ON fx_rate_observations "
    "(source,source_series_key,source_record_id,revision_key)",
    "CREATE TABLE IF NOT EXISTS fx_rate_retrievals ("
    "retrieval_id TEXT PRIMARY KEY, observation_id TEXT NOT NULL REFERENCES "
    "fx_rate_observations(observation_id) ON DELETE CASCADE, retrieved_at TEXT NOT NULL, "
    "payload_sha256 TEXT, UNIQUE(observation_id,retrieved_at,payload_sha256))",
    "CREATE INDEX IF NOT EXISTS idx_fx_retrieval_observation ON "
    "fx_rate_retrievals(observation_id,retrieved_at)",
)


def migrate(db: sqlite3.Connection) -> int:
    """Create pilot-owned tables idempotently without replacing legacy data."""
    db.execute("SAVEPOINT fx_ledger_migration")
    try:
        for statement in DDL:
            db.execute(statement)
        count = db.execute("SELECT COUNT(*) FROM fx_rate_observations").fetchone()[0]
        db.execute("RELEASE fx_ledger_migration")
        return count
    except BaseException:
        db.execute("ROLLBACK TO fx_ledger_migration")
        db.execute("RELEASE fx_ledger_migration")
        raise


def rollback(db: sqlite3.Connection) -> None:
    """Remove only pilot-owned tables while preserving caller transaction state."""
    db.execute("SAVEPOINT fx_ledger_rollback")
    try:
        db.execute("DROP TABLE IF EXISTS fx_rate_retrievals")
        db.execute("DROP TABLE IF EXISTS fx_rate_observations")
        db.execute("RELEASE fx_ledger_rollback")
    except BaseException:
        db.execute("ROLLBACK TO fx_ledger_rollback")
        db.execute("RELEASE fx_ledger_rollback")
        raise


def _timestamp(value: str, name: str) -> str:
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except (AttributeError, TypeError, ValueError) as exc:
        raise ValueError(f"{name}_invalid") from exc
    if parsed.tzinfo is None:
        raise ValueError(f"{name}_timezone_required")
    return parsed.astimezone(timezone.utc).isoformat()


def _date(value: str, name: str) -> str:
    try:
        parsed = date.fromisoformat(value)
    except (AttributeError, TypeError, ValueError) as exc:
        raise ValueError(f"{name}_invalid") from exc
    if parsed.isoformat() != value:
        raise ValueError(f"{name}_invalid")
    return value


def _public_cutoff(value: str) -> tuple[datetime | None, date]:
    """Parse an exact timestamp or a date-only end-of-day public cutoff."""
    if isinstance(value, str) and len(value) == 10:
        cutoff_date = date.fromisoformat(_date(value, "as_of_public"))
        return None, cutoff_date
    normalized = _timestamp(value, "as_of_public")
    cutoff = datetime.fromisoformat(normalized)
    return cutoff, cutoff.date()


def _currency(value: str, name: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"{name}_invalid")
    code = value.strip().upper()
    if len(code) != 3 or not code.isalpha() or not code.isascii():
        raise ValueError(f"{name}_invalid")
    return code


def _decimal(value: str | int | Decimal, name: str, *, positive: bool = False) -> Decimal:
    if isinstance(value, bool) or isinstance(value, float):
        raise ValueError(f"{name}_invalid")
    try:
        parsed = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise ValueError(f"{name}_invalid") from exc
    if not parsed.is_finite() or (positive and parsed <= 0):
        raise ValueError(f"{name}_invalid")
    return parsed


def _decimal_text(value: Decimal) -> str:
    # Decimal.normalize() applies the ambient precision and can silently round.
    text = format(value, "f")
    return text.rstrip("0").rstrip(".") if "." in text else text


def _required_text(value: str, name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{name}_required")
    return value.strip()


def _sha256(value: str | None, name: str) -> str | None:
    if value is None or value == "":
        return None
    if (not isinstance(value, str) or len(value) != 64
            or any(ch not in "0123456789abcdef" for ch in value)):
        raise ValueError(f"{name}_invalid")
    return value


def record_rate_observation(
    db: sqlite3.Connection,
    *,
    fixing_date: str,
    base_currency: str,
    quote_currency: str,
    rate: str | int | Decimal,
    rate_kind: str,
    source: str,
    source_series_key: str,
    source_record_id: str,
    revision_key: str,
    evidence_url: str,
    first_known_at: str,
    retrieved_at: str,
    public_availability_precision: str,
    public_available_at: str | None = None,
    public_available_date: str | None = None,
    fixing_at: str | None = None,
    source_rate_value: str | None = None,
    source_base_currency: str | None = None,
    source_quote_currency: str | None = None,
    source_payload_sha256: str | None = None,
) -> str:
    """Append one immutable fixing/quote revision and its retrieval timestamp.

    Only direct source pairs are accepted. Re-importing the same revision may
    add a retrieval event, but cannot change its rate or first-known timestamp.
    """
    fixing_date = _date(fixing_date, "fixing_date")
    base = _currency(base_currency, "base_currency")
    quote = _currency(quote_currency, "quote_currency")
    if base == quote:
        raise ValueError("currency_pair_must_differ")
    if rate_kind not in RATE_KINDS:
        raise ValueError("rate_kind_invalid")
    normalized_rate = _decimal(rate, "rate", positive=True)
    direct_source_base = _currency(source_base_currency or base, "source_base_currency")
    direct_source_quote = _currency(source_quote_currency or quote, "source_quote_currency")
    if (direct_source_base, direct_source_quote) != (base, quote):
        raise ValueError("reciprocal_or_pair_rewrite_not_supported")
    raw_rate = str(rate) if source_rate_value is None else _required_text(source_rate_value, "source_rate_value")
    if _decimal(raw_rate, "source_rate_value", positive=True) != normalized_rate:
        raise ValueError("source_rate_value_mismatch")
    source = _required_text(source, "source")
    source_series_key = _required_text(source_series_key, "source_series_key")
    source_record_id = _required_text(source_record_id, "source_record_id")
    revision_key = _required_text(revision_key, "revision_key")
    evidence_url = _required_text(evidence_url, "evidence_url")
    if not evidence_url.startswith("https://") or any(ch.isspace() or ord(ch) < 32 for ch in evidence_url):
        raise ValueError("evidence_url_https_required")
    first_known = _timestamp(first_known_at, "first_known_at")
    retrieved = _timestamp(retrieved_at, "retrieved_at")
    if datetime.fromisoformat(first_known) > datetime.fromisoformat(retrieved):
        raise ValueError("first_known_after_retrieval")
    if public_availability_precision not in {"timestamp", "date", "unknown"}:
        raise ValueError("public_availability_precision_invalid")
    if public_availability_precision == "timestamp":
        if public_available_at is None or public_available_date is not None:
            raise ValueError("public_timestamp_required")
        public_at = _timestamp(public_available_at, "public_available_at")
        public_date = None
    elif public_availability_precision == "date":
        if public_available_date is None or public_available_at is not None:
            raise ValueError("public_date_required")
        public_at = None
        public_date = _date(public_available_date, "public_available_date")
    else:
        if public_available_at is not None or public_available_date is not None:
            raise ValueError("public_availability_must_be_unknown")
        public_at = public_date = None
    fixing_time = _timestamp(fixing_at, "fixing_at") if fixing_at is not None else None
    if fixing_time is not None:
        fixing_instant = datetime.fromisoformat(fixing_time)
        if fixing_instant > datetime.fromisoformat(retrieved):
            raise ValueError("fixing_after_retrieval")
        if public_at is not None and fixing_instant > datetime.fromisoformat(public_at):
            raise ValueError("fixing_after_publication")
    source_fixing_time = fixing_at
    source_public_time = public_available_at
    payload_hash = _sha256(source_payload_sha256, "source_payload_sha256")

    identity = "\x1f".join((source, source_series_key, fixing_date, base, quote,
                              rate_kind, revision_key))
    observation_id = str(uuid5(NAMESPACE_URL, "yelsky-fx:" + identity))
    immutable = (
        observation_id, fixing_date, fixing_time, source_fixing_time, rate_kind, base, quote,
        "quote_per_base", _decimal_text(normalized_rate), raw_rate, base, quote,
        "direct", public_availability_precision, public_at, source_public_time, public_date,
        source, source_series_key, source_record_id, revision_key, evidence_url,
        payload_hash,
    )
    existing = db.execute(
        "SELECT observation_id,fixing_date,fixing_at,source_fixing_at,rate_kind,base_currency,quote_currency,units,rate,"
        "source_rate_value,source_base_currency,source_quote_currency,normalization_method,"
        "public_availability_precision,public_available_at,source_public_available_at,public_available_date,source,source_series_key,"
        "source_record_id,revision_key,evidence_url,source_payload_sha256,first_known_at "
        "FROM fx_rate_observations WHERE source=? AND source_series_key=? AND fixing_date=? "
        "AND base_currency=? AND quote_currency=? AND rate_kind=? AND revision_key=?",
        (source, source_series_key, fixing_date, base, quote, rate_kind, revision_key),
    ).fetchone()
    if existing is None:
        db.execute(
            "INSERT INTO fx_rate_observations (observation_id,fixing_date,fixing_at,source_fixing_at,rate_kind,base_currency,"
            "quote_currency,units,rate,source_rate_value,source_base_currency,source_quote_currency,"
            "normalization_method,public_availability_precision,public_available_at,source_public_available_at,public_available_date,"
            "first_known_at,source,source_series_key,source_record_id,revision_key,evidence_url,source_payload_sha256) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            immutable[:17] + (first_known,) + immutable[17:],
        )
    else:
        existing_immutable = tuple(existing[:23])
        if existing_immutable != immutable:
            raise ValueError("revision_content_conflict_new_revision_required")
        observation_id = existing[0]
        if datetime.fromisoformat(first_known) < datetime.fromisoformat(existing[23]):
            raise ValueError("first_known_rewrite_not_supported")
        if datetime.fromisoformat(retrieved) < datetime.fromisoformat(existing[23]):
            raise ValueError("retrieval_before_original_first_known")

    retrieval_id = str(uuid5(NAMESPACE_URL, "yelsky-fx-retrieval:" + "\x1f".join((
        observation_id, retrieved, payload_hash or ""))))
    db.execute(
        "INSERT OR IGNORE INTO fx_rate_retrievals "
        "(retrieval_id,observation_id,retrieved_at,payload_sha256) VALUES (?,?,?,?)",
        (retrieval_id, observation_id, retrieved, payload_hash),
    )
    return observation_id


def rates_as_of(
    db: sqlite3.Connection,
    *,
    base_currency: str,
    quote_currency: str,
    fixing_date: str,
    rate_kind: str,
    as_of_public: str,
    as_of_known: str,
    source: str | None = None,
    source_series_key: str | None = None,
) -> list[dict]:
    """Return each source series' latest eligible revision for the exact fixing.

    Equally timed latest revisions remain ambiguous; no lexical revision tie-break.
    An eligible retrieval is required in addition to first-known time.
    A date-only public cutoff includes date-precision releases on that date.
    For an exact intraday cutoff, date-precision releases are included only
    after that publication date has ended. Unknown public times are excluded.
    """
    base = _currency(base_currency, "base_currency")
    quote = _currency(quote_currency, "quote_currency")
    if base == quote:
        raise ValueError("currency_pair_must_differ")
    fixing_date = _date(fixing_date, "fixing_date")
    if rate_kind not in RATE_KINDS:
        raise ValueError("rate_kind_invalid")
    public_cutoff, public_day = _public_cutoff(as_of_public)
    known_cutoff = _timestamp(as_of_known, "as_of_known")
    query = (
        "SELECT * FROM fx_rate_observations WHERE base_currency=? AND quote_currency=? "
        "AND fixing_date=? AND rate_kind=?"
    )
    params: list[str] = [base, quote, fixing_date, rate_kind]
    if source is not None:
        query += " AND source=?"
        params.append(source)
    if source_series_key is not None:
        query += " AND source_series_key=?"
        params.append(source_series_key)
    cursor = db.execute(query, params)
    columns = [description[0] for description in cursor.description]
    fetched = cursor.fetchall()
    rows = [dict(row) if isinstance(row, sqlite3.Row) else dict(zip(columns, row))
            for row in fetched]
    known_instant = datetime.fromisoformat(known_cutoff)
    eligible = []
    for row in rows:
        first_known = datetime.fromisoformat(row["first_known_at"])
        if first_known > known_instant:
            continue
        if not _eligible_retrievals(db, row, known_instant):
            continue
        if row["fixing_at"] is not None:
            fixing = datetime.fromisoformat(row["fixing_at"])
            if fixing > known_instant or (public_cutoff is not None and fixing > public_cutoff):
                continue
        if row["public_availability_precision"] == "timestamp":
            published = datetime.fromisoformat(row["public_available_at"])
            if public_cutoff is None:
                public_limit = datetime.combine(public_day, time.max, tzinfo=timezone.utc)
            else:
                public_limit = public_cutoff
            if published > public_limit:
                continue
        elif row["public_availability_precision"] == "date":
            published_date = date.fromisoformat(row["public_available_date"])
            if public_cutoff is None:
                if published_date > public_day:
                    continue
            elif published_date >= public_day:
                continue
        else:
            continue
        eligible.append(row)

    latest: dict[tuple, list[dict]] = {}
    for row in eligible:
        key = (row["source"], row["source_series_key"], row["fixing_date"],
               row["base_currency"], row["quote_currency"], row["rate_kind"])
        current = latest.get(key, [])
        rank = datetime.fromisoformat(row["first_known_at"])
        if not current or rank > datetime.fromisoformat(current[0]["first_known_at"]):
            latest[key] = [row]
        elif rank == datetime.fromisoformat(current[0]["first_known_at"]):
            current.append(row)
    return sorted((row for group in latest.values() for row in group),
                  key=lambda row: (row["source"], row["source_series_key"], row["revision_key"]))


def _eligible_retrievals(db, row, cutoff):
    """Use actual UTC instants, not variable-width ISO string comparisons."""
    first_known = datetime.fromisoformat(row["first_known_at"])
    events = db.execute(
        "SELECT retrieved_at FROM fx_rate_retrievals WHERE observation_id=?",
        (row["observation_id"],),
    ).fetchall()
    return sorted((event[0] for event in events
                   if first_known <= datetime.fromisoformat(event[0]) <= cutoff),
                  key=datetime.fromisoformat)


def get_rate(db: sqlite3.Connection, **query) -> dict | None:
    """Return one exact-pair fixing, or fail when source selection is ambiguous."""
    rows = rates_as_of(db, **query)
    if not rows:
        return None
    if len(rows) != 1:
        raise ValueError("rate_ambiguous_select_source_or_series")
    return rows[0]


def convert_amount(
    db: sqlite3.Connection,
    *,
    amount: str | int | Decimal,
    base_currency: str,
    quote_currency: str,
    fixing_date: str,
    rate_kind: str,
    as_of_public: str,
    as_of_known: str,
    source: str | None = None,
    source_series_key: str | None = None,
) -> dict | None:
    """Convert using one exact, direct-pair observation without currency rounding."""
    original = _decimal(amount, "amount")
    base = _currency(base_currency, "base_currency")
    quote = _currency(quote_currency, "quote_currency")
    if base == quote:
        raise ValueError("currency_pair_must_differ")
    row = get_rate(
        db, base_currency=base, quote_currency=quote, fixing_date=fixing_date,
        rate_kind=rate_kind, as_of_public=as_of_public, as_of_known=as_of_known,
        source=source, source_series_key=source_series_key,
    )
    if row is None:
        return None
    rate = Decimal(row["rate"])
    with localcontext() as context:
        context.prec = max(context.prec, len(original.as_tuple().digits) + len(rate.as_tuple().digits))
        converted = original * rate
    known_cutoff = _timestamp(as_of_known, "as_of_known")
    retrieval = _eligible_retrievals(db, row, datetime.fromisoformat(known_cutoff))
    if not retrieval:
        return None
    return {
        "original_amount": _decimal_text(original),
        "original_currency": base,
        "converted_amount": _decimal_text(converted),
        "converted_currency": quote,
        "fixing_date": row["fixing_date"],
        "fixing_at": row["fixing_at"],
        "source_fixing_at": row["source_fixing_at"],
        "rate": row["rate"],
        "rate_units": row["units"],
        "rate_kind": row["rate_kind"],
        "observation_id": row["observation_id"],
        "source": row["source"],
        "source_series_key": row["source_series_key"],
        "source_record_id": row["source_record_id"],
        "revision_key": row["revision_key"],
        "selected_as_of_public": as_of_public,
        "selected_as_of_known": known_cutoff,
        "public_availability_precision": row["public_availability_precision"],
        "public_available_at": row["public_available_at"],
        "source_public_available_at": row["source_public_available_at"],
        "public_available_date": row["public_available_date"],
        "first_known_at": row["first_known_at"],
        "first_retrieved_at": retrieval[0],
        "last_retrieved_at": retrieval[-1],
        "evidence_url": row["evidence_url"],
    }
