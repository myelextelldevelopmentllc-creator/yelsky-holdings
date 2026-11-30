"""Synthetic-only offline WDI package contract. No network, files or production wiring."""
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from hashlib import sha256
import json
import re

from .economic_vintage_prep import _utc

MAX_PAGES = 40
MAX_BYTES = 2_000_000
MAX_ROWS = 100_000
SUPPORTED = frozenset({
    "NY.GDP.MKTP.CD", "NY.GDP.MKTP.KD.ZG", "NY.GDP.PCAP.CD",
    "FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS", "SP.POP.TOTL",
    "NE.TRD.GNFS.ZS", "BN.CAB.XOKA.GD.ZS",
})


def _integer(value):
    if type(value) is int:
        return value
    if isinstance(value, str) and re.fullmatch(r"[0-9]{1,9}", value):
        return int(value)
    raise ValueError("invalid pagination integer")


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
class FixtureRequest:
    """One series and explicit provider geography codes; not canonical countries."""
    indicator: str
    codes: tuple[str, ...]
    first_year: int
    last_year: int
    retrieved_at: datetime
    rights: str = "synthetic_only"

    def __post_init__(self):
        if self.rights != "synthetic_only" or self.indicator not in SUPPORTED:
            raise ValueError("unsupported series or non-synthetic rights")
        if type(self.codes) is not tuple or not self.codes or any(
                not isinstance(c, str) or not re.fullmatch(r"[A-Z0-9]{3}", c) for c in self.codes):
            raise ValueError("explicit source codes required")
        if len(set(self.codes)) != len(self.codes):
            raise ValueError("duplicate requested source code")
        if (type(self.first_year) is not int or type(self.last_year) is not int
                or not 1960 <= self.first_year <= self.last_year <= _utc(self.retrieved_at).year):
            raise ValueError("invalid annual query interval")
        if len(self.codes) * (self.last_year - self.first_year + 1) > MAX_ROWS:
            raise ValueError("requested grid too large")


@dataclass(frozen=True)
class SnapshotRow:
    code: str
    year: int
    value: Decimal | None
    unit_as_reported: str
    obs_status: str
    decimals_as_reported: int
    page_sha256: str


@dataclass(frozen=True)
class Snapshot:
    request: FixtureRequest
    source_updated: date
    rows: tuple[SnapshotRow, ...]
    page_hashes: tuple[str, ...]

    @property
    def counts(self):
        reported = sum(r.value is not None for r in self.rows)
        return {"requested_cells": len(self.rows), "reported": reported,
                "not_reported": len(self.rows) - reported}

    @property
    def public_release_known(self):
        return False


def validate_fixture_pages(request, pages):
    """Fail closed on partial/mixed batches; return an in-memory snapshot only.

    WDI lastupdated is not the original observation release date. No Vintage
    objects, data persistence or entitlement approval are produced here.
    """
    if not isinstance(request, FixtureRequest):
        raise ValueError("typed synthetic request required")
    if type(pages) not in (tuple, list) or not 1 <= len(pages) <= MAX_PAGES:
        raise ValueError("bounded page collection required")
    expected = {(c, y) for c in request.codes
                for y in range(request.first_year, request.last_year + 1)}
    headers = None
    page_hashes = {}
    result = {}
    total_bytes = 0
    for raw in pages:
        if type(raw) is not bytes or not 0 < len(raw) <= MAX_BYTES:
            raise ValueError("bounded UTF-8 page bytes required")
        total_bytes += len(raw)
        if total_bytes > MAX_PAGES * MAX_BYTES:
            raise ValueError("batch byte limit exceeded")
        digest = sha256(raw).hexdigest()
        payload = json.loads(raw.decode("utf-8"), parse_float=Decimal,
                             object_pairs_hook=_unique_object, parse_constant=_invalid_constant)
        if not isinstance(payload, list) or len(payload) != 2:
            raise ValueError("invalid response or provider error")
        meta, rows = payload
        if not isinstance(meta, dict) or not isinstance(rows, list):
            raise ValueError("invalid metadata or missing row array")
        if _integer(meta.get("sourceid")) != 2:
            raise ValueError("not source 2")
        page, page_count, per_page, total = (
            _integer(meta.get(k)) for k in ("page", "pages", "per_page", "total"))
        update = _date(meta.get("lastupdated"))
        if update > _utc(request.retrieved_at).date():
            raise ValueError("update after retrieval")
        if not (1 <= page <= page_count <= MAX_PAGES and 1 <= per_page <= MAX_ROWS
                and total == len(expected) and page_count == (total + per_page - 1) // per_page):
            raise ValueError("pagination or query-grid mismatch")
        if len(rows) != min(per_page, total - (page - 1) * per_page):
            raise ValueError("truncated or oversized page")
        header = (page_count, per_page, total, update)
        if headers is None:
            headers = header
        if header != headers or page in page_hashes:
            raise ValueError("mixed editions or duplicate page")
        page_hashes[page] = digest
        for row in rows:
            if not isinstance(row, dict) or not isinstance(row.get("indicator"), dict):
                raise ValueError("invalid row")
            if row["indicator"].get("id") != request.indicator:
                raise ValueError("mixed indicator")
            code, year = row.get("countryiso3code"), row.get("date")
            if not isinstance(code, str) or not isinstance(year, str) or not re.fullmatch(r"[0-9]{4}", year):
                raise ValueError("invalid source code or year")
            key = (code, int(year))
            if key not in expected or key in result:
                raise ValueError("out-of-scope or duplicate cell")
            if "value" not in row:
                raise ValueError("missing value field")
            value = row["value"]
            if value is not None:
                if type(value) not in (int, Decimal):
                    raise ValueError("numeric or null value required")
                value = Decimal(value)
                if not value.is_finite():
                    raise ValueError("nonfinite value")
            unit, status = row.get("unit"), row.get("obs_status")
            if not isinstance(unit, str) or not isinstance(status, str):
                raise ValueError("unit and observation status required")
            decimals = _integer(row.get("decimal"))
            if not 0 <= decimals <= 20:
                raise ValueError("unsupported source decimals")
            result[key] = SnapshotRow(code, key[1], value, unit, status, decimals, digest)
    if len(page_hashes) != headers[0] or result.keys() != expected:
        raise ValueError("incomplete package")
    return Snapshot(request, headers[3], tuple(result[k] for k in sorted(result)),
                    tuple(page_hashes[p] for p in sorted(page_hashes)))
