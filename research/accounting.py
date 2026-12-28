"""Offline, reviewed accounting concept mapping; no automatic equivalence or FX.

Raw fact revisions and mapping decisions are append-only through this API.
Only exact, version-pinned matches can produce a normalized concept label.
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


_SCOPE = ("source", "standard", "taxonomy", "taxonomy_version", "tag",
          "period_basis", "unit", "currency", "dimensions")
_SCOPE_SQL = """
    source TEXT NOT NULL, standard TEXT NOT NULL, taxonomy TEXT NOT NULL,
    taxonomy_version TEXT NOT NULL, tag TEXT NOT NULL, period_basis TEXT NOT NULL,
    unit TEXT NOT NULL, currency TEXT NOT NULL, dimensions TEXT NOT NULL
"""
_TIMES_SQL = """
    public_available_at TEXT NOT NULL, first_known_at TEXT NOT NULL,
    observed_at TEXT NOT NULL, reviewed_at TEXT NOT NULL,
    evidence_url TEXT NOT NULL, reviewer TEXT NOT NULL, rationale TEXT NOT NULL
"""


def migrate(db: sqlite3.Connection) -> None:
    """Add only pilot-owned tables. Canonical issuer registry must exist."""
    with _atomic(db, "accounting_migrate"):
        db.execute("SELECT entity_id FROM entity_registry LIMIT 0")
        db.execute(f"""CREATE TABLE IF NOT EXISTS accounting_fact_observations (
            fact_id TEXT PRIMARY KEY,
            entity_id TEXT NOT NULL REFERENCES entity_registry(entity_id),
            source_record_id TEXT NOT NULL, filing_id TEXT NOT NULL,
            period_start TEXT, period_end TEXT NOT NULL, raw_value TEXT NOT NULL,
            {_SCOPE_SQL}, {_TIMES_SQL})""")
        db.execute(f"""CREATE TABLE IF NOT EXISTS accounting_mapping_rules (
            mapping_id TEXT PRIMARY KEY, mapping_version TEXT NOT NULL,
            canonical_concept TEXT NOT NULL, {_SCOPE_SQL}, {_TIMES_SQL})""")
        db.execute("""CREATE INDEX IF NOT EXISTS idx_accounting_fact_cutoffs
            ON accounting_fact_observations(entity_id, public_available_at, first_known_at)""")
        db.execute("""CREATE INDEX IF NOT EXISTS idx_accounting_mapping_lookup
            ON accounting_mapping_rules(mapping_version, source, standard, taxonomy,
            taxonomy_version, tag, period_basis, unit, currency, dimensions)""")


def rollback(db: sqlite3.Connection) -> None:
    """Drop only pilot-owned data; leave caller transaction and legacy facts intact."""
    with _atomic(db, "accounting_rollback"):
        db.execute("DROP TABLE IF EXISTS accounting_mapping_rules")
        db.execute("DROP TABLE IF EXISTS accounting_fact_observations")


def _required(value, name):
    if not isinstance(value, str) or not value or value != value.strip() or any(ord(c) < 32 for c in value):
        raise ValueError(name + "_invalid")
    return value


def _timestamp(value, name):
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.utcoffset() is None:
            raise ValueError()
        return dt.astimezone(timezone.utc).isoformat(timespec="microseconds")
    except (AttributeError, TypeError, ValueError, OverflowError) as exc:
        raise ValueError(name + "_invalid") from exc


def _date(value, name):
    try:
        if date.fromisoformat(value).isoformat() != value:
            raise ValueError()
        return value
    except (TypeError, ValueError) as exc:
        raise ValueError(name + "_invalid") from exc


def _scope(*, source, standard, taxonomy, taxonomy_version, tag,
           period_basis, unit, currency, dimensions):
    result = {k: _required(v, k) for k, v in (
        ("source", source), ("standard", standard), ("taxonomy", taxonomy),
        ("taxonomy_version", taxonomy_version), ("tag", tag), ("unit", unit))}
    if standard not in ("US-GAAP", "IFRS", "OTHER"):
        raise ValueError("standard_invalid")
    if period_basis not in ("instant", "duration"):
        raise ValueError("period_basis_invalid")
    # Empty currency denotes explicitly nonmonetary, never an unknown currency.
    if not isinstance(currency, str) or (currency and not re.fullmatch(r"[A-Z]{3}", currency)):
        raise ValueError("currency_invalid")
    if not isinstance(dimensions, dict):
        raise ValueError("dimensions_invalid")
    for axis, member in dimensions.items():
        _required(axis, "axis")
        _required(member, "member")
    result.update(period_basis=period_basis, currency=currency,
                  dimensions=json.dumps(dimensions, sort_keys=True, separators=(",", ":"), ensure_ascii=True))
    return result


def _evidence(*, public_available_at, first_known_at, observed_at, reviewed_at,
              evidence_url, reviewer, rationale):
    values = {k: _timestamp(v, k) for k, v in (
        ("public_available_at", public_available_at), ("first_known_at", first_known_at),
        ("observed_at", observed_at), ("reviewed_at", reviewed_at))}
    # This pilot accepts public-source observations only; never backdate local knowledge.
    if not (values["public_available_at"] <= values["first_known_at"] <=
            values["observed_at"] <= values["reviewed_at"]):
        raise ValueError("timestamp_order_invalid")
    try:
        url = urlsplit(_required(evidence_url, "evidence_url"))
        if url.scheme != "https" or not url.hostname or url.username is not None or url.password is not None or any(c.isspace() for c in evidence_url):
            raise ValueError()
    except ValueError as exc:
        raise ValueError("evidence_url_invalid") from exc
    values.update(evidence_url=evidence_url, reviewer=_required(reviewer, "reviewer"),
                  rationale=_required(rationale, "rationale"))
    return values


def _read(db, sql, args=()):
    cur = db.execute(sql, args)
    names = [item[0] for item in cur.description]
    return [dict(zip(names, row)) for row in cur.fetchall()]


def _append(db, table, key, data):
    identifier = hashlib.sha256(json.dumps(data, sort_keys=True, separators=(",", ":"),
                                           ensure_ascii=True).encode()).hexdigest()
    values = {key: identifier, **data}
    columns = ",".join(values)
    marks = ",".join("?" for _ in values)
    with _atomic(db, "accounting_append"):
        # Do not ignore constraints other than an idempotent primary-key replay.
        db.execute(f"INSERT INTO {table} ({columns}) VALUES ({marks}) "
                   f"ON CONFLICT({key}) DO NOTHING", tuple(values.values()))
        rows = _read(db, f"SELECT * FROM {table} WHERE {key}=?", (identifier,))
        if rows != [values]:
            raise ValueError("immutable_record_conflict")
    return identifier


def record_fact(db: sqlite3.Connection, *, entity_id: str, source_record_id: str,
                filing_id: str, period_start: str | None, period_end: str,
                raw_value: str, scope: dict, evidence: dict) -> str:
    """Retain a reviewed as-reported numeric fact; no unit, sign or value conversion."""
    entity_id = _required(entity_id, "entity_id")
    if db.execute("SELECT 1 FROM entity_registry WHERE entity_id=? AND kind='issuer'",
                  (entity_id,)).fetchone() is None:
        raise ValueError("issuer_entity_required")
    scope = _scope(**scope)
    evidence = _evidence(**evidence)
    end = _date(period_end, "period_end")
    # As-reported observations use the UTC publication day. A forecast
    # cannot be normalized as a completed fiscal period.
    if end > evidence["public_available_at"][:10]:
        raise ValueError("period_after_publication")
    if scope["period_basis"] == "instant":
        if period_start is not None:
            raise ValueError("instant_start_forbidden")
        start = None
    else:
        start = _date(period_start, "period_start")
        if start > end:
            raise ValueError("period_order_invalid")
    raw = _required(raw_value, "raw_value")
    try:
        if not re.fullmatch(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?", raw) or not Decimal(raw).is_finite():
            raise ValueError()
    except (InvalidOperation, ValueError) as exc:
        raise ValueError("raw_value_invalid") from exc
    return _append(db, "accounting_fact_observations", "fact_id", {
        "entity_id": entity_id, "source_record_id": _required(source_record_id, "source_record_id"),
        "filing_id": _required(filing_id, "filing_id"), "period_start": start,
        "period_end": end, "raw_value": raw, **scope, **evidence})


def record_mapping(db: sqlite3.Connection, *, mapping_version: str, canonical_concept: str,
                   scope: dict, evidence: dict) -> str:
    """Append an explicitly reviewed rule scoped to an exact source concept."""
    return _append(db, "accounting_mapping_rules", "mapping_id", {
        "mapping_version": _required(mapping_version, "mapping_version"),
        "canonical_concept": _required(canonical_concept, "canonical_concept"),
        **_scope(**scope), **_evidence(**evidence)})


def normalize_as_of(db: sqlite3.Connection, *, entity_id: str, mapping_version: str,
                    as_of_public: str, as_of_known: str) -> list[dict]:
    """Return all eligible fact revisions and exact mapping candidates.

    Mapping review and observation must already be locally known. Multiple
    eligible rules are ambiguous even when their labels agree; no latest-wins
    selection, fallback to another version, or value transformation is allowed.
    """
    public = _timestamp(as_of_public, "as_of_public")
    known = _timestamp(as_of_known, "as_of_known")
    version = _required(mapping_version, "mapping_version")
    entity = _required(entity_id, "entity_id")
    eligible = "public_available_at<=? AND first_known_at<=? AND observed_at<=? AND reviewed_at<=?"
    cutoffs = (public, known, known, known)
    # Keep earlier imports intact, but apply the chronology check to them too.
    facts = _read(db, "SELECT * FROM accounting_fact_observations WHERE entity_id=? "
                  "AND period_end<=substr(public_available_at,1,10) AND " +
                  eligible + " ORDER BY period_end, source, source_record_id, fact_id",
                  (entity, *cutoffs))
    matches = " AND ".join(k + "=?" for k in _SCOPE)
    results = []
    for fact in facts:
        rules = _read(db, "SELECT * FROM accounting_mapping_rules WHERE mapping_version=? AND " +
                      matches + " AND " + eligible + " ORDER BY mapping_id",
                      (version, *(fact[k] for k in _SCOPE), *cutoffs))
        results.append({"fact": fact, "mapping_version": version,
                        "status": "mapped" if len(rules) == 1 else ("ambiguous" if rules else "unmapped"),
                        "canonical_concept": rules[0]["canonical_concept"] if len(rules) == 1 else None,
                        "mapping_candidates": rules})
    return results
