"""Manually reviewed BEA release facts; offline research evidence, not production ingestion."""
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from hashlib import sha256
import json

from .economic_vintage_prep import _utc

RIGHTS_URL = "https://www.bea.gov/help/faq/147"
ATTRIBUTION = "Source: U.S. Bureau of Economic Analysis"
SERIES = "bea:nipa:real_gdp:qoq_saar"
PERIOD = "2023-Q4"
# Review occurred Nov 29 ET / Nov 30 UTC. No fabricated historical local
# ingestion time: eligibility starts after that UTC review day.
KNOWN_NOT_BEFORE = datetime(2026, 12, 1, tzinfo=timezone.utc)


@dataclass(frozen=True)
class ReleaseFact:
    release_id: str
    stage: str
    public_at: datetime
    value: Decimal
    source_url: str
    series: str = SERIES
    period: str = PERIOD
    unit: str = "percent"
    basis: str = "real; seasonally adjusted; quarter-on-quarter annualized"
    locator: str = "Opening real GDP estimate; Table 1"
    rights_url: str = RIGHTS_URL
    attribution: str = ATTRIBUTION
    known_not_before: datetime = KNOWN_NOT_BEFORE

    @property
    def record_sha256(self):
        """Hash the transcribed record, not original downloaded document bytes."""
        fields = {k: str(v) for k, v in vars(self).items()}
        return sha256(json.dumps(fields, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def utc(y, m, d, hour, minute):
    return datetime(y, m, d, hour, minute, tzinfo=timezone.utc)


RELEASES = (
    ReleaseFact("BEA 24-02", "advance", utc(2024, 1, 25, 13, 30), Decimal("3.3"),
                "https://www.bea.gov/news/2024/gross-domestic-product-fourth-quarter-and-year-2023-advance-estimate"),
    ReleaseFact("BEA 24-05", "second", utc(2024, 2, 28, 13, 30), Decimal("3.2"),
                "https://www.bea.gov/news/2024/gross-domestic-product-fourth-quarter-and-year-2023-second-estimate"),
    ReleaseFact("BEA 24-11", "third", utc(2024, 3, 28, 12, 30), Decimal("3.4"),
                "https://www.bea.gov/news/2024/gross-domestic-product-fourth-quarter-and-year-2023-third-estimate-gdp-industry-and"),
)


def public_reconstruction(series, period, *, as_of_public):
    """Retrospective publisher chronology within this finite reviewed seed only.

    NOT a YELSKY historical knowledge claim. A later cutoff returns the last
    reviewed release, not a claim it was still the latest published estimate.
    """
    cutoff = _utc(as_of_public)
    if series != SERIES or period != PERIOD:
        return None
    return max((r for r in RELEASES if r.public_at <= cutoff),
               key=lambda r: r.public_at, default=None)


def known_reconstruction(series, period, *, as_of_public, as_of_known):
    """Require conservative local review availability in addition to public time."""
    known = _utc(as_of_known)
    row = public_reconstruction(series, period, as_of_public=as_of_public)
    return row if row and known >= row.known_not_before else None


def reviewed_revision(series, period, *, as_of_public, as_of_known):
    """Exact change from previous reviewed estimate, in percentage points."""
    row = known_reconstruction(series, period, as_of_public=as_of_public,
                               as_of_known=as_of_known)
    if row is None:
        return None
    previous = max((r for r in RELEASES if r.public_at < row.public_at
                    and r.series == series and r.period == period
                    and r.known_not_before <= _utc(as_of_known)),
                   key=lambda r: r.public_at, default=None)
    return None if previous is None else (previous, row, row.value - previous.value)
