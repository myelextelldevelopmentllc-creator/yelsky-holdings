"""Reviewed, listing-scoped historical price reconstruction (offline pilot).

Exact rational arithmetic; cash entitlements are not reinvested. The legacy
prices table is not an immutable vintage store and is deliberately not read.
"""
from __future__ import annotations

from contextlib import contextmanager
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from fractions import Fraction
import hashlib
import json
import re
import sqlite3
from urllib.parse import urlsplit
from uuid import NAMESPACE_URL, uuid5

METHOD = "listing-close-split-cash-entitlement-v1"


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


def migrate(db: sqlite3.Connection):
    with _atomic(db, "price_reconstruction_migrate"):
        db.execute("""CREATE TABLE IF NOT EXISTS price_reconstruction_runs (
            run_id TEXT PRIMARY KEY, security_id INTEGER NOT NULL REFERENCES securities(security_id),
            method TEXT NOT NULL, payload_json TEXT NOT NULL)""")


def rollback(db: sqlite3.Connection):
    with _atomic(db, "price_reconstruction_rollback"):
        db.execute("DROP TABLE IF EXISTS price_reconstruction_runs")


def _text(value, name):
    if not isinstance(value, str) or not value.strip() or value != value.strip() or any(ord(c) < 32 for c in value):
        raise ValueError(name + "_invalid")
    return value


def _time(value, name):
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.utcoffset() is None:
            raise ValueError()
        return dt
    except (ValueError, TypeError, AttributeError, OverflowError) as exc:
        raise ValueError(name + "_invalid") from exc


def _day(value):
    try:
        if date.fromisoformat(value).isoformat() != value:
            raise ValueError()
        return value
    except (ValueError, TypeError) as exc:
        raise ValueError("date_invalid") from exc


def _currency(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Z]{3}", value):
        raise ValueError("currency_invalid")
    return value


def _number(value, name, *, allow_zero=False):
    # Restrict input size and exponent to avoid unbounded fraction construction.
    if not isinstance(value, str) or len(value) > 100 or not re.fullmatch(r"[+-]?[0-9]+(?:\.[0-9]+)?", value):
        raise ValueError(name + "_invalid")
    try:
        d = Decimal(value)
        if not d.is_finite() or d < 0 or (not allow_zero and d == 0):
            raise ValueError()
        return Fraction(d)
    except (ValueError, InvalidOperation) as exc:
        raise ValueError(name + "_invalid") from exc


def _url(value):
    value = _text(value, "evidence_url")
    parts = urlsplit(value)
    if parts.scheme != "https" or not parts.hostname or parts.username is not None or parts.password is not None or any(c.isspace() for c in value):
        raise ValueError("evidence_url_invalid")
    return value


def _rational(value):
    return {"numerator": str(value.numerator), "denominator": str(value.denominator)}


def _timely(record, public, known, *, review=False):
    published = _time(record["public_available_at"], "public_available_at")
    first = _time(record["first_known_at"], "first_known_at")
    observed = _time(record["observed_at"], "observed_at")
    reviewed = _time(record["reviewed_at"], "reviewed_at") if review else observed
    if not published <= first <= observed <= reviewed:
        raise ValueError("timestamp_order_invalid")
    return published <= public and reviewed <= known


def _price(record, security_id, public, known):
    fields = {"security_id", "source", "record_id", "currency", "price_date", "close_at",
              "raw_close", "policy", "public_available_at", "first_known_at", "observed_at", "evidence_url"}
    if set(record) != fields or record["security_id"] != security_id or record["policy"] != "unadjusted":
        raise ValueError("raw_price_scope_invalid")
    _text(record["source"], "source")
    _text(record["record_id"], "record_id")
    _url(record["evidence_url"])
    _currency(record["currency"])
    close = _time(record["close_at"], "close_at")
    if close.date().isoformat() != _day(record["price_date"]) or close > _time(record["public_available_at"], "public_available_at"):
        raise ValueError("price_close_date_or_availability_invalid")
    if not _timely(record, public, known):
        raise ValueError("price_not_available")
    return _number(record["raw_close"], "raw_close")


def _verify_action_identity(row):
    """Verify the retained row against the existing corporate-action ID contract.

    This detects inconsistent ledger rows, not authenticity of source evidence.
    Keep the existing writer's canonical field order and UUID namespace.
    """
    source_fields = ("source", "source_record_id", "reviewer", "review_note")
    if any(not isinstance(row[key], str) or not row[key] or row[key] != row[key].strip()
           for key in source_fields):
        raise ValueError("action_observation_integrity_failure")
    seed = json.dumps([row["security_id"], row["source"], row["source_record_id"]],
                      separators=(",", ":"))
    action_id = str(uuid5(NAMESPACE_URL, "https://yelsky.local/corporate-action/" + seed))
    fields = ("action_type", "announcement_date", "ex_date", "record_date", "pay_date",
              "effective_date", "ratio_numerator", "ratio_denominator", "cash_amount",
              "currency", "public_available_at", "first_known_at", "observed_at",
              "evidence_url", "reviewer", "reviewed_at", "review_note")
    revision = hashlib.sha256(json.dumps([row[key] for key in fields],
        separators=(",", ":"), ensure_ascii=True).encode()).hexdigest()
    observation_id = str(uuid5(NAMESPACE_URL,
        f"https://yelsky.local/corporate-action-observation/{action_id}/{revision}"))
    if (row["action_id"], row["revision_key"], row["observation_id"]) != (
            action_id, revision, observation_id):
        raise ValueError("action_observation_integrity_failure")


def _calculate(db: sqlite3.Connection, *, security_id: int, start_price: dict,
                end_price: dict, coverage: dict, as_of_public: str, as_of_known: str) -> dict:
    """Calculate one reviewed close-to-close interval without writing.

    Coverage is a caller-reviewed attestation for one listing and action source,
    not inferred from an empty ledger. Ambiguous revisions and action ordering
    fail closed. No network or legacy price writes.
    """
    if isinstance(security_id, bool) or not isinstance(security_id, int) or db.execute(
            "SELECT 1 FROM securities WHERE security_id=?", (security_id,)).fetchone() is None:
        raise ValueError("listing_required")
    public = _time(as_of_public, "as_of_public")
    known = _time(as_of_known, "as_of_known")
    start = _price(start_price, security_id, public, known)
    end = _price(end_price, security_id, public, known)
    start_day, end_day = start_price["price_date"], end_price["price_date"]
    if start_day >= end_day or _time(start_price["close_at"], "close_at") >= _time(end_price["close_at"], "close_at"):
        raise ValueError("interval_invalid")
    if start_price["source"] != end_price["source"] or start_price["currency"] != end_price["currency"]:
        raise ValueError("price_series_mismatch")
    fields = {"security_id", "start_date", "end_date", "action_source", "complete",
              "same_instrument", "reviewer", "rationale", "evidence_url",
              "public_available_at", "first_known_at", "observed_at", "reviewed_at"}
    if (set(coverage) != fields or coverage["security_id"] != security_id
            or coverage["start_date"] != start_day or coverage["end_date"] != end_day
            or coverage["complete"] is not True or coverage["same_instrument"] is not True):
        raise ValueError("reviewed_coverage_required")
    source = _text(coverage["action_source"], "action_source")
    _text(coverage["reviewer"], "reviewer")
    _text(coverage["rationale"], "rationale")
    _url(coverage["evidence_url"])
    if (_time(coverage["public_available_at"], "public_available_at") < _time(end_price["close_at"], "close_at")
            or not _timely(coverage, public, known, review=True)):
        raise ValueError("coverage_not_available")

    cursor = db.execute("SELECT * FROM corporate_action_observations WHERE security_id=? AND source=?",
                        (security_id, source))
    columns = [col[0] for col in cursor.description]
    grouped = {}
    for raw in cursor:
        row = dict(zip(columns, raw))
        # Compare actual timestamps rather than variable-precision ISO strings.
        if not _timely(row, public, known, review=True):
            continue
        _verify_action_identity(row)
        grouped.setdefault(row["action_id"], []).append(row)

    events = []
    for revisions in grouped.values():
        dates = []
        for row in revisions:
            kind = row["action_type"]
            day = row["ex_date"] if kind == "cash_dividend" else row["effective_date"]
            if day is None:
                raise ValueError("action_date_unknown")
            dates.append(_day(day))
        if not any(start_day < day <= end_day for day in dates):
            continue
        if len(revisions) != 1:
            raise ValueError("action_revision_ambiguous")
        row, day = revisions[0], dates[0]
        if row["action_type"] not in ("split", "cash_dividend"):
            raise ValueError("unsupported_action")
        if row["action_type"] == "split" and row["ex_date"] not in (None, day):
            raise ValueError("split_date_conflict")
        events.append((day, row))
    events.sort(key=lambda item: (item[0], item[1]["observation_id"]))
    if len({day for day, _ in events}) != len(events):
        raise ValueError("same_day_actions_ambiguous")

    shares = Fraction(1)
    cash = Fraction(0)
    factors = []
    for day, row in events:
        if row["action_type"] == "split":
            ratio = _number(row["ratio_numerator"], "split_numerator") / _number(row["ratio_denominator"], "split_denominator")
            shares *= ratio
            factors.append({"effective_date": day, "observation_id": row["observation_id"],
                            "new_shares_per_old_share": _rational(ratio)})
        else:
            if row["currency"] != start_price["currency"]:
                raise ValueError("dividend_currency_mismatch")
            cash += shares * _number(row["cash_amount"], "cash_amount", allow_zero=True)

    payload = {
        "method": METHOD, "security_id": security_id,
        "as_of_public": public.astimezone(timezone.utc).isoformat(),
        "as_of_known": known.astimezone(timezone.utc).isoformat(),
        "start_price": start_price, "end_price": end_price, "coverage": coverage,
        "actions": [row for _, row in events], "split_factors": factors,
        "start_close_split_adjusted_to_end_basis": _rational(start / shares),
        "ending_shares_per_initial_share": _rational(shares),
        "cash_entitlements_per_initial_share": _rational(cash),
        "split_adjusted_price_return": _rational(end * shares / start - 1),
        "cash_inclusive_holding_period_return": _rational((end * shares + cash) / start - 1),
        "dividend_reinvestment": False,
    }
    serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    run_id = hashlib.sha256(serialized.encode()).hexdigest()
    return {"run_id": run_id, **payload}


def _persist(db: sqlite3.Connection, result: dict) -> None:
    run_id = result["run_id"]
    payload = {key: value for key, value in result.items() if key != "run_id"}
    serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    with _atomic(db, "price_reconstruction_insert"):
        db.execute("INSERT INTO price_reconstruction_runs VALUES (?,?,?,?) ON CONFLICT(run_id) DO NOTHING",
                   (run_id, payload["security_id"], METHOD, serialized))
        saved = db.execute("SELECT payload_json FROM price_reconstruction_runs WHERE run_id=?", (run_id,)).fetchone()
        if saved is None or saved[0] != serialized:
            raise ValueError("run_conflict")
        get_run(db, run_id)


def reconstruct(db: sqlite3.Connection, *, security_id: int, start_price: dict,
                end_price: dict, coverage: dict, as_of_public: str, as_of_known: str) -> dict:
    """Calculate and persist the reviewed interval in a single transaction."""
    with _atomic(db, "price_reconstruction_calculate"):
        result = _calculate(db, security_id=security_id, start_price=start_price,
                            end_price=end_price, coverage=coverage,
                            as_of_public=as_of_public, as_of_known=as_of_known)
        _persist(db, result)
        return result


def get_run(db: sqlite3.Connection, run_id: str) -> dict | None:
    """Validate and deterministically replay without inserting or changing rows."""
    with _atomic(db, "price_reconstruction_read"):
        return _read_run(db, run_id)


def _read_run(db, run_id):
    row = db.execute("SELECT security_id, method, payload_json FROM price_reconstruction_runs WHERE run_id=?", (run_id,)).fetchone()
    if row is None:
        return None
    security_id, method, serialized = row
    if not isinstance(serialized, str) or hashlib.sha256(serialized.encode()).hexdigest() != run_id:
        raise ValueError("run_integrity_failure")
    try:
        payload = json.loads(serialized)
    except (ValueError, TypeError) as exc:
        raise ValueError("run_integrity_failure") from exc
    if (not isinstance(payload, dict) or "run_id" in payload
            or type(payload.get("security_id")) is not int
            or payload["security_id"] != security_id
            or payload.get("method") != METHOD or method != METHOD):
        raise ValueError("run_envelope_integrity_failure")
    try:
        expected = _calculate(db, security_id=security_id, start_price=payload["start_price"],
            end_price=payload["end_price"], coverage=payload["coverage"],
            as_of_public=payload["as_of_public"], as_of_known=payload["as_of_known"])
    except (ValueError, KeyError, TypeError, AttributeError, ArithmeticError) as exc:
        raise ValueError("run_replay_integrity_failure") from exc
    # Compare canonical digest, not Python equality (True == 1).
    if expected["run_id"] != run_id:
        raise ValueError("run_replay_integrity_failure")
    return {"run_id": run_id, **payload}
