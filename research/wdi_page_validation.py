"""Shared synthetic WDI response validation, with explicit caller profiles.

No provider access, persistence, licensing authorization or release inference.
"""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from hashlib import sha256
import json
import re

from .economic_vintage_prep import _utc

MAX_PAGES = 40
MAX_BYTES = 2_000_000


def _integer(value, minimum, maximum):
    if isinstance(value, str) and re.fullmatch(r"[0-9]{1,9}", value):
        value = int(value)
    if type(value) is not int or not minimum <= value <= maximum:
        raise ValueError("invalid bounded integer")
    return value


def _unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate JSON key")
        result[key] = value
    return result


def _invalid_constant(value):
    raise ValueError("nonfinite JSON constant")


def _date(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError("ISO calendar date required")
    return date.fromisoformat(value)


@dataclass(frozen=True)
class ValidatedCell:
    code: str
    year: int
    value: Decimal | None
    unit: str
    status: str
    decimals: int | None
    digest: str


def validate_pages(pages, *, expected, indicator, retrieved_at, complete_grid,
                   max_rows, max_per_page, max_total_bytes, require_metadata,
                   allowed_units=None, max_status_length=None):
    """Validate complete returned pagination; optionally require every requested cell."""
    known = _utc(retrieved_at)
    if not expected or len(expected) > max_rows:
        raise ValueError("invalid requested grid")
    if type(pages) not in (tuple, list) or not 1 <= len(pages) <= MAX_PAGES:
        raise ValueError("bounded page collection required")
    if (any(type(p) is not bytes or not 0 < len(p) <= MAX_BYTES for p in pages)
            or sum(map(len, pages)) > max_total_bytes):
        raise ValueError("bounded page bytes required")
    common = None
    page_hashes, result = {}, {}
    for raw in pages:
        digest = sha256(raw).hexdigest()
        try:
            payload = json.loads(raw.decode("utf-8"), parse_float=Decimal,
                                 object_pairs_hook=_unique_object, parse_constant=_invalid_constant)
        except (UnicodeError, RecursionError, ArithmeticError, ValueError) as error:
            raise ValueError("invalid fixture JSON") from error
        if (not isinstance(payload, list) or len(payload) != 2
                or not isinstance(payload[0], dict) or not isinstance(payload[1], list)):
            raise ValueError("invalid response shape")
        meta, rows = payload
        _integer(meta.get("sourceid"), 2, 2)
        page = _integer(meta.get("page"), 1, MAX_PAGES)
        count = _integer(meta.get("pages"), 1, MAX_PAGES)
        per_page = _integer(meta.get("per_page"), 1, max_per_page)
        total = _integer(meta.get("total"), 1, min(max_rows, len(expected)))
        updated = _date(meta.get("lastupdated"))
        if (updated > known.date() or page > count
                or count != (total + per_page - 1) // per_page
                or (complete_grid and total != len(expected))):
            raise ValueError("pagination or query-grid mismatch")
        header = (count, per_page, total, updated)
        if common is None:
            common = header
        if (header != common or page in page_hashes
                or len(rows) != min(per_page, total - (page - 1) * per_page)):
            raise ValueError("duplicate, mixed or incomplete page")
        page_hashes[page] = digest
        for row in rows:
            if not isinstance(row, dict) or not isinstance(row.get("indicator"), dict):
                raise ValueError("invalid row")
            code, year = row.get("countryiso3code"), row.get("date")
            if (row["indicator"].get("id") != indicator or not isinstance(code, str)
                    or not isinstance(year, str) or not re.fullmatch(r"[0-9]{4}", year)):
                raise ValueError("invalid indicator or source scope")
            key = (code, int(year))
            if key not in expected or key in result or "value" not in row:
                raise ValueError("out-of-scope, duplicate or absent value")
            value = row["value"]
            if value is not None:
                if type(value) not in (int, Decimal):
                    raise ValueError("numeric or null value required")
                value = Decimal(value)
                if not value.is_finite():
                    raise ValueError("nonfinite value")
            unit = row.get("unit") if require_metadata else row.get("unit", "")
            status = row.get("obs_status") if require_metadata else row.get("obs_status", "")
            if (not isinstance(unit, str) or not isinstance(status, str)
                    or (allowed_units is not None and unit not in allowed_units)
                    or (max_status_length is not None and len(status) > max_status_length)):
                raise ValueError("invalid unit or observation status")
            decimals = _integer(row.get("decimal"), 0, 20) if require_metadata else None
            result[key] = ValidatedCell(code, key[1], value, unit, status, decimals, digest)
    count, _, total, updated = common
    if (set(page_hashes) != set(range(1, count + 1)) or len(result) != total
            or (complete_grid and result.keys() != expected)):
        raise ValueError("incomplete package")
    return (updated, tuple(result[k] for k in sorted(result)),
            tuple(page_hashes[p] for p in sorted(page_hashes)))
