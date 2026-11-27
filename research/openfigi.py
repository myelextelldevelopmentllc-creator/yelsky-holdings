"""Pure OpenFIGI V3 response validation; no network, storage or credential access.

Reference metadata is not issuer identity or evidence of historical listing status.
"""
from __future__ import annotations

from dataclasses import dataclass
import re

_FIGI = re.compile(r"[B-DF-HJ-NP-TV-Z]{2}G[B-DF-HJ-NP-TV-Z0-9]{8}[0-9]", re.ASCII)
MAX_MAPPING_JOBS = 20  # Yelsky initial policy, not provider maximum.
MAX_PAGE_ROWS = 100
MAX_MAPPING_ROWS = 15000


class OpenFigiResponseError(ValueError):
    """Malformed or unsupported provider response; no raw payload in message."""


def valid_figi(value: object) -> bool:
    if not isinstance(value, str) or _FIGI.fullmatch(value) is None:
        return False
    total = 0
    for i, char in enumerate(value[:11]):
        number = int(char) if char.isdigit() else ord(char) - 55
        number *= 1 if i % 2 == 0 else 2
        total += number // 10 + number % 10
    return (10 - total % 10) % 10 == int(value[-1])


@dataclass(frozen=True)
class Instrument:
    figi: str
    composite_figi: str | None
    share_class_figi: str | None
    ticker: str | None
    name: str | None
    exchange_code: str | None
    market_sector: str | None
    security_type: str | None
    security_type2: str | None
    security_description: str | None


def _optional_text(row: dict, field: str) -> str | None:
    value = row.get(field)
    if value is not None and not isinstance(value, str):
        raise OpenFigiResponseError("invalid metadata type")
    return value


def _instrument(row: object) -> Instrument:
    if not isinstance(row, dict) or not valid_figi(row.get("figi")):
        raise OpenFigiResponseError("invalid instrument FIGI")
    for field in ("compositeFIGI", "shareClassFIGI"):
        if row.get(field) is not None and not valid_figi(row[field]):
            raise OpenFigiResponseError("invalid parent FIGI")
    return Instrument(row["figi"], row.get("compositeFIGI"), row.get("shareClassFIGI"),
                      *(_optional_text(row, f) for f in (
                          "ticker", "name", "exchCode", "marketSector",
                          "securityType", "securityType2", "securityDescription")))


def _rows(data: object, maximum: int) -> tuple[Instrument, ...]:
    if not isinstance(data, list) or len(data) > maximum:
        raise OpenFigiResponseError("invalid result count")
    return tuple(_instrument(row) for row in data)


@dataclass(frozen=True)
class MappingOutcome:
    position: int
    status: str
    candidates: tuple[Instrument, ...] = ()


def parse_mapping(response: object, expected_jobs: int) -> tuple[MappingOutcome, ...]:
    """Preserve request order, candidates and independent per-job status."""
    if (type(expected_jobs) is not int or not 1 <= expected_jobs <= MAX_MAPPING_JOBS
            or not isinstance(response, list) or len(response) != expected_jobs):
        raise OpenFigiResponseError("invalid mapping response length")
    outcomes = []
    for index, job in enumerate(response):
        if not isinstance(job, dict):
            raise OpenFigiResponseError("invalid mapping result")
        kinds = [field for field in ("data", "warning", "error") if field in job]
        if len(kinds) != 1:
            raise OpenFigiResponseError("invalid mapping outcome")
        kind = kinds[0]
        if kind == "data":
            candidates = _rows(job["data"], MAX_MAPPING_ROWS)
            if not candidates:
                raise OpenFigiResponseError("empty mapping data")
            # Retain every row, including duplicate or conflicting FIGI metadata.
            status = "single_candidate" if len(candidates) == 1 else "review_required"
            outcomes.append(MappingOutcome(index, status, candidates))
        else:
            if not isinstance(job[kind], str) or not job[kind].strip():
                raise OpenFigiResponseError("invalid provider outcome")
            # Avoid returning arbitrary provider error text, which may echo inputs.
            status = "no_match" if kind == "warning" and job[kind].strip().lower().rstrip(".") == "no identifier found" else ("provider_warning" if kind == "warning" else "provider_error")
            outcomes.append(MappingOutcome(index, status))
    return tuple(outcomes)


@dataclass(frozen=True)
class DiscoveryPage:
    candidates: tuple[Instrument, ...]
    next_cursor: str | None
    total: int | None


def parse_discovery(response: object, previous_cursor: str | None = None) -> DiscoveryPage:
    """Parse one page only; callers must enforce a total page and rate budget."""
    if not isinstance(response, dict) or "error" in response or "warning" in response:
        raise OpenFigiResponseError("invalid discovery response")
    rows = _rows(response.get("data"), MAX_PAGE_ROWS)
    cursor = response.get("next")
    if cursor is not None and (not isinstance(cursor, str) or not cursor.strip()
                               or len(cursor) > 16384 or cursor == previous_cursor):
        raise OpenFigiResponseError("invalid or repeated cursor")
    total = response.get("total")
    if total is not None and (type(total) is not int or total < len(rows)):
        raise OpenFigiResponseError("invalid discovery total")
    return DiscoveryPage(rows, cursor, total)
