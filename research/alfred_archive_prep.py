"""Offline synthetic ALFRED real-time-period contract; never fetches or stores FRED data."""
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from hashlib import sha256
import json
import re

from .economic_vintage_prep import _utc

MAX_ROWS = 10000
MAX_BYTES = 2_000_000
SERIES = "GDPC1"
API_DOC = "https://fred.stlouisfed.org/docs/api/fred/series_observations.html"
TERMS = "https://fred.stlouisfed.org/legal/terms/"


def _date(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        raise ValueError("invalid date")
    return date.fromisoformat(value)


def _unique(pairs):
    result = {}
    for k, v in pairs:
        if k in result:
            raise ValueError("duplicate JSON key")
        result[k] = v
    return result


def _constant(value):
    raise ValueError("nonfinite JSON constant")


def _int(value, minimum, maximum):
    if type(value) is not int or not minimum <= value <= maximum:
        raise ValueError("invalid integer metadata")
    return value


@dataclass(frozen=True)
class ArchiveRow:
    period_start: date
    archive_start: date
    archive_end: date
    value: Decimal | None
    digest: str


@dataclass(frozen=True)
class ArchiveFixture:
    series: str
    window_start: date
    window_end: date
    known_at: datetime
    rows: tuple[ArchiveRow, ...]
    digest: str
    rights: str = "synthetic_only"

    def select(self, period_start, archive_date, *, as_of_known):
        """Archived state, not certified original release or intraday availability."""
        known = _utc(as_of_known)
        if type(period_start) is not date or type(archive_date) is not date:
            raise ValueError("date required")
        if known < self.known_at or not self.window_start <= archive_date <= self.window_end:
            return None
        return next((r for r in self.rows if r.period_start == period_start
                     and r.archive_start <= archive_date <= r.archive_end), None)


def parse_fixture(raw, *, series, window_start, window_end, retrieved_at,
                  rights="synthetic_only"):
    """Accept a complete, single-page output_type=1 native-level synthetic response.

    Query boundary dates may clip provider real-time intervals. They are not
    independently verified publication timestamps. Series identity is supplied
    by the reviewed request context because observations responses lack it.
    """
    if rights != "synthetic_only" or series != SERIES:
        raise ValueError("synthetic GDPC1-shaped fixture only")
    known = _utc(retrieved_at)
    if (type(window_start) is not date or type(window_end) is not date
            or not window_start <= window_end <= known.date()
            or (window_end - window_start).days > 3660):
        raise ValueError("invalid bounded archive window")
    if type(raw) is not bytes or not 0 < len(raw) <= MAX_BYTES:
        raise ValueError("bounded fixture bytes required")
    try:
        p = json.loads(raw.decode("utf-8"), object_pairs_hook=_unique,
                       parse_constant=_constant)
    except (UnicodeError, ValueError, RecursionError) as exc:
        raise ValueError("invalid fixture JSON") from exc
    if not isinstance(p, dict) or not isinstance(p.get("observations"), list):
        raise ValueError("invalid response shape")
    if (_date(p.get("realtime_start")) != window_start
            or _date(p.get("realtime_end")) != window_end
            or _int(p.get("output_type"), 1, 1) != 1 or p.get("units") != "lin"
            or _int(p.get("offset"), 0, 0) != 0):
        raise ValueError("unexpected request metadata")
    count = _int(p.get("count"), 0, MAX_ROWS)
    limit = _int(p.get("limit"), 1, MAX_ROWS)
    if count != len(p["observations"]) or count > limit:
        raise ValueError("partial response")
    digest = sha256(raw).hexdigest()
    rows = []
    for item in p["observations"]:
        if not isinstance(item, dict):
            raise ValueError("invalid row")
        period = _date(item.get("date"))
        start, end = _date(item.get("realtime_start")), _date(item.get("realtime_end"))
        if (period.day != 1 or period.month not in (1, 4, 7, 10)
                or not window_start <= start <= end <= window_end or period > start):
            raise ValueError("invalid period or archive interval")
        raw_value = item.get("value")
        if raw_value == ".":
            value = None
        elif (isinstance(raw_value, str) and len(raw_value) <= 80
              and re.fullmatch(r"-?[0-9]+(?:\.[0-9]+)?", raw_value)):
            value = Decimal(raw_value)
            if value < 0:
                raise ValueError("negative real GDP level")
        else:
            raise ValueError("invalid value")
        rows.append(ArchiveRow(period, start, end, value, digest))
    rows.sort(key=lambda r: (r.period_start, r.archive_start, r.archive_end))
    previous = None
    for row in rows:
        if (previous is not None and previous.period_start == row.period_start
                and row.archive_start <= previous.archive_end):
            raise ValueError("ambiguous overlapping archive intervals")
        previous = row
    return ArchiveFixture(series, window_start, window_end, known, tuple(rows), digest)
