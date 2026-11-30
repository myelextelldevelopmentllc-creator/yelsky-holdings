"""Strict synthetic WDI v2 snapshot adapter; no network, persistence or vintage inference."""
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from hashlib import sha256
import json
import re

from .economic_vintage_prep import _utc

SERIES = "NY.GDP.MKTP.KD.ZG"
METADATA_URL = "https://databank.worldbank.org/metadataglossary/world-development-indicators/series/" + SERIES
TERMS_URL = "https://www.worldbank.org/ext/en/legal/terms-conditions/datasets"
MAX_PAGES = 40
MAX_BYTES = 2_000_000
MAX_ROWS = 20_000


def _reject_constant(value):
    raise ValueError("nonfinite JSON constant")


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate JSON key")
        result[key] = value
    return result


def _integer(value, minimum, maximum):
    if isinstance(value, str) and re.fullmatch(r"[0-9]{1,8}", value):
        value = int(value)
    if type(value) is not int or not minimum <= value <= maximum:
        raise ValueError("invalid pagination integer")
    return value


def _date(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError("invalid update date")
    return date.fromisoformat(value)


@dataclass(frozen=True)
class SnapshotRow:
    code: str
    period: str
    value: Decimal | None
    observation_status: str
    source_updated: date
    known_at: datetime
    page_digest: str
    indicator: str = SERIES
    unit: str = "annual percent change"
    public_at: None = None
    rights: str = "synthetic_only"


@dataclass(frozen=True)
class Snapshot:
    rows: tuple[SnapshotRow, ...]
    requested_pairs: int
    missing_pairs: tuple[tuple[str, str], ...]
    null_values: int
    source_updated: date
    known_at: datetime
    page_digests: tuple[str, ...]


def validate_fixture(pages, *, economies, years, retrieved_at, rights="synthetic_only"):
    """Parse one complete bounded response batch for an explicit synthetic cohort.

    No authoritative country identity, verified release, license grant or
    production authorization follows from schema validation. Absent pairs
    are recorded separately from explicitly null values.
    """
    if rights != "synthetic_only":
        raise ValueError("synthetic fixtures only")
    known = _utc(retrieved_at)
    if not isinstance(economies, (tuple, list)) or not isinstance(years, (tuple, list)):
        raise ValueError("explicit finite cohort and period lists required")
    if (not economies or len(economies) > 250 or not years or len(years) > 100
            or any(not isinstance(c, str) or not re.fullmatch(r"[A-Z0-9]{3}", c) for c in economies)
            or any(type(y) is not int or not 1960 <= y <= known.year for y in years)
            or len(set(economies)) != len(economies) or len(set(years)) != len(years)):
        raise ValueError("invalid fixture scope")
    scope = {(c, str(y)) for c in economies for y in years}
    if len(scope) > MAX_ROWS:
        raise ValueError("scope too large")
    if (not isinstance(pages, (tuple, list)) or not 1 <= len(pages) <= MAX_PAGES
            or any(type(p) is not bytes or not p or len(p) > MAX_BYTES for p in pages)
            or sum(map(len, pages)) > 8_000_000):
        raise ValueError("bounded page bytes required")
    all_rows = {}
    page_hashes = {}
    common = None
    for raw in pages:
        digest = sha256(raw).hexdigest()
        try:
            payload = json.loads(raw.decode("utf-8"), parse_float=Decimal,
                                 parse_constant=_reject_constant, object_pairs_hook=_unique_object)
        except (UnicodeError, RecursionError, ArithmeticError, ValueError) as error:
            raise ValueError("invalid fixture JSON") from error
        if (not isinstance(payload, list) or len(payload) != 2
                or not isinstance(payload[0], dict) or not isinstance(payload[1], list)):
            raise ValueError("invalid response shape")
        meta, rows = payload
        if _integer(meta.get("sourceid"), 2, 2) != 2:
            raise ValueError("unexpected source")
        page = _integer(meta.get("page"), 1, MAX_PAGES)
        count = _integer(meta.get("pages"), 1, MAX_PAGES)
        limit = _integer(meta.get("per_page"), 1, 1000)
        total = _integer(meta.get("total"), 1, MAX_ROWS)
        updated = _date(meta.get("lastupdated"))
        if updated > known.date() or page > count or count != (total + limit - 1) // limit:
            raise ValueError("inconsistent page metadata")
        state = (count, limit, total, updated)
        if common is not None and state != common:
            raise ValueError("mixed snapshot metadata")
        common = state
        if page in page_hashes or len(rows) != min(limit, total - (page - 1) * limit):
            raise ValueError("duplicate or incomplete page")
        page_hashes[page] = digest
        for row in rows:
            if not isinstance(row, dict) or not isinstance(row.get("indicator"), dict):
                raise ValueError("invalid row")
            c, y = row.get("countryiso3code"), row.get("date")
            if (not isinstance(c, str) or not isinstance(y, str) or (c, y) not in scope
                    or row["indicator"].get("id") != SERIES or "value" not in row
                    or row.get("unit", "") not in ("", "annual percent change")):
                raise ValueError("unexpected row scope or unit")
            value = row["value"]
            if value is not None:
                if type(value) not in (int, Decimal):
                    raise ValueError("numeric JSON value or null required")
                value = Decimal(value)
                if not value.is_finite():
                    raise ValueError("nonfinite value")
            status = row.get("obs_status", "")
            if not isinstance(status, str) or len(status) > 80:
                raise ValueError("invalid observation status")
            key = (c, y)
            if key in all_rows:
                raise ValueError("duplicate observation")
            all_rows[key] = SnapshotRow(c, y, value, status, updated, known, digest)
    count, _, total, updated = common
    if set(page_hashes) != set(range(1, count + 1)) or len(all_rows) != total:
        raise ValueError("incomplete response batch")
    ordered = tuple(all_rows[k] for k in sorted(all_rows))
    return Snapshot(ordered, len(scope), tuple(sorted(scope - set(all_rows))),
                    sum(r.value is None for r in ordered), updated, known,
                    tuple(page_hashes[i] for i in range(1, count + 1)))
