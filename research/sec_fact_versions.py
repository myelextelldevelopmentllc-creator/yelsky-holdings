"""Preserve alternate SEC company-fact receipts without changing the lookup key.

The ordinary case retains a single row in financial_facts. Only keys with
distinct receipts need extra storage. Their archive includes the first receipt.
The SQL projection is never used as the source of a later archive version.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date
from decimal import Decimal
import json

SCHEMA = """
CREATE TABLE IF NOT EXISTS sec_fact_versions (
    cik TEXT NOT NULL REFERENCES issuers(cik),
    tag TEXT NOT NULL,
    source_sha256 TEXT NOT NULL REFERENCES sources(sha256),
    receipt_json TEXT NOT NULL,
    PRIMARY KEY(cik,tag,receipt_json)
) WITHOUT ROWID;
"""

_DEI = ("dei", "EntityCommonStockSharesOutstanding", "shares")
_INSERT = "INSERT OR REPLACE INTO financial_facts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)"


def _key(row):
    return (*row[:6], row[7], row[12])


def _encode(row):
    return json.dumps(row, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def _day(value):
    try:
        return value if date.fromisoformat(value).isoformat() == value else None
    except (TypeError, ValueError):
        return None


def _signature(row):
    """1 and 1.0 agree. A Boolean is never a numeric observation."""
    try:
        amount = json.loads(row[6], parse_float=Decimal, parse_int=Decimal)
        if not isinstance(amount, Decimal) or not amount.is_finite():
            return None
    except (TypeError, ValueError):
        return None
    return amount, row[8], row[9]


def _groups(db, cik):
    groups = defaultdict(dict)
    for raw, in db.execute("SELECT receipt_json FROM sec_fact_versions WHERE cik=?", (cik,)):
        row = tuple(json.loads(raw))
        groups[_key(row)][raw] = row
    return groups


def _projection(group):
    # A filing that is not yet public cannot displace an earlier observation.
    # The dated review below applies conflicts once both receipts are visible.
    eligible = {key: r for key, r in group.items() if _day(r[9])}
    first = min((r[9] for r in eligible.values()), default=None)
    choices = {k: r for k, r in eligible.items() if r[9] == first}
    result = (choices or group)[min(choices or group)]
    if not choices or (tuple(result[1:4]) != _DEI and len({_signature(r) for r in choices.values()}) > 1):
        # Keep no arbitrary amount in legacy numeric readers. The exact
        # observations remain in the version log for inspection and recovery.
        result = (*result[:6], "null", *result[7:])
    return result


def _hold_share_conflicts(db, cik, groups, previous, points):
    # Cover observations may also have multiple frames. Keep the original
    # share reader's conflict table, dating each hold to the first conflict.
    observations = defaultdict(list)
    for key, row in {**previous, **points}.items():
        if tuple(row[1:4]) == _DEI and not row[4]:
            receipts = groups[key].values() if key in groups else [row]
            observations[row[5], row[7]].extend(r for r in receipts if _day(r[9]))
    held = []
    for (end, accession), receipts in observations.items():
        if len(receipts) < 2:
            continue
        ordered = sorted(receipts, key=lambda r: (r[9], r[13]))
        first = _signature(ordered[0])
        for row in ordered[1:]:
            if first != _signature(row):
                held.append((cik, end, accession, row[9], row[13]))
                break
    db.executemany("INSERT OR IGNORE INTO share_fact_conflicts VALUES(?,?,?,?,?)", held)


def retain_companyfacts(db, cik, rows):
    """Write inside the caller's source/issuer transaction, one CIK at a time."""
    # Only the exact common-share cover tag uses the dated share conflict path.
    other, points = [], {}
    previous = {_key(r): tuple(r) for r in db.execute(
        "SELECT * FROM financial_facts WHERE cik=? AND (taxonomy='us-gaap' "
        "OR (taxonomy=? AND tag=? AND unit=?))", (cik, *_DEI))}
    groups = _groups(db, cik)
    pending = {}
    for row in rows:
        if row[1] != "us-gaap" and row[1:4] != _DEI:
            other.append(row)
            continue
        key = _key(row)
        prior = points.get(key, previous.get(key))
        if key in groups or (prior is not None and prior != row):
            # Seed once from the old database. Never re-import a derived null.
            if key not in groups:
                raw = _encode(prior)
                groups[key][raw] = prior
                pending[raw] = prior
            raw = _encode(row)
            if raw not in groups[key]:
                groups[key][raw] = row
                pending[raw] = row
        points[key] = row
    db.executemany("INSERT OR IGNORE INTO sec_fact_versions VALUES (?,?,?,?)",
                   ((cik, r[2], r[13], raw) for raw, r in pending.items()))
    for key in groups.keys() & points.keys():
        points[key] = _projection(groups[key])
    _hold_share_conflicts(db, cik, groups, previous, points)
    db.executemany(_INSERT, other)
    db.executemany(_INSERT, (row for key, row in points.items() if row != previous.get(key)))


def disputed_inputs(db, cik, as_of):
    """Return contested tag/unit/start/end/accession keys, strictly before as_of."""
    disputed = set()
    for variants in _groups(db, cik).values():
        public = [r for r in variants.values() if _day(r[9]) and r[9] < as_of]
        signatures = {_signature(r) for r in public}
        if len(signatures) > 1 or None in signatures:
            disputed.update((r[2], r[3], r[4], r[5], r[7]) for r in public)
    return disputed
