"""Strict synthetic WDI v2 snapshot adapter; no network, persistence or vintage inference."""
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
import re

from .economic_vintage_prep import _utc
from .wdi_page_validation import validate_pages

SERIES = "NY.GDP.MKTP.KD.ZG"
METADATA_URL = "https://databank.worldbank.org/metadataglossary/world-development-indicators/series/" + SERIES
TERMS_URL = "https://www.worldbank.org/ext/en/legal/terms-conditions/datasets"
MAX_PAGES = 40
MAX_BYTES = 2_000_000
MAX_ROWS = 20_000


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
    scope = {(c, y) for c in economies for y in years}
    updated, cells, digests = validate_pages(
        pages, expected=scope, indicator=SERIES, retrieved_at=known,
        complete_grid=False, max_rows=MAX_ROWS, max_per_page=1000,
        max_total_bytes=8_000_000, require_metadata=False,
        allowed_units=("", "annual percent change"), max_status_length=80)
    rows = tuple(SnapshotRow(c.code, str(c.year), c.value, c.status,
                             updated, known, c.digest) for c in cells)
    absent = scope - {(c.code, c.year) for c in cells}
    return Snapshot(rows, len(scope), tuple(sorted((c, str(y)) for c,y in absent)),
                    sum(r.value is None for r in rows), updated, known, digests)
