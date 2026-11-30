"""Synthetic-only offline WDI package contract. No network, files or production wiring."""
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
import re

from .economic_vintage_prep import _utc
from .wdi_page_validation import validate_pages

MAX_PAGES = 40
MAX_BYTES = 2_000_000
MAX_ROWS = 100_000
SUPPORTED = frozenset({
    "NY.GDP.MKTP.CD", "NY.GDP.MKTP.KD.ZG", "NY.GDP.PCAP.CD",
    "FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS", "SP.POP.TOTL",
    "NE.TRD.GNFS.ZS", "BN.CAB.XOKA.GD.ZS",
})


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
    expected = {(c, y) for c in request.codes
                for y in range(request.first_year, request.last_year + 1)}
    updated, cells, digests = validate_pages(
        pages, expected=expected, indicator=request.indicator,
        retrieved_at=request.retrieved_at, complete_grid=True, max_rows=MAX_ROWS,
        max_per_page=MAX_ROWS, max_total_bytes=MAX_PAGES * MAX_BYTES,
        require_metadata=True)
    rows = tuple(SnapshotRow(c.code, c.year, c.value, c.unit, c.status,
                             c.decimals, c.digest) for c in cells)
    return Snapshot(request, updated, rows, digests)
