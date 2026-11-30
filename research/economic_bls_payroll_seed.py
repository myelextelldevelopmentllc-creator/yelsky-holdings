"""Bounded, original-publisher BLS payroll release evidence. No runtime ingestion."""
from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256
import json
from .economic_vintage_prep import _utc

SERIES = "bls:ces:total_nonfarm:monthly_change_sa"
RIGHTS_URL = "https://www.bls.gov/opub/copyright-information.htm"
ATTRIBUTION = "U.S. Bureau of Labor Statistics"
# Manual review on November 29 ET / November 30 UTC; next-day bound, not ingestion.
KNOWN_NOT_BEFORE = datetime(2026, 12, 1, tzinfo=timezone.utc)


@dataclass(frozen=True)
class Release:
    release_id: str
    public_at: datetime
    url: str


@dataclass(frozen=True)
class PayrollFact:
    release: Release
    period: str
    change_jobs: int
    stage: str
    locator: str
    series: str = SERIES
    unit: str = "jobs"
    basis: str = "total nonfarm payrolls; seasonally adjusted; over-the-month change"
    rights_url: str = RIGHTS_URL
    attribution: str = ATTRIBUTION
    known_not_before: datetime = KNOWN_NOT_BEFORE

    @property
    def record_digest(self):
        # Transcription fingerprint, not a source-document byte digest.
        return sha256(json.dumps({
            "release": self.release.release_id,
            "public_at": self.release.public_at.isoformat(),
            "url": self.release.url, "period": self.period, "value": self.change_jobs,
            "stage": self.stage, "locator": self.locator, "series": self.series,
            "unit": self.unit, "basis": self.basis, "rights_url": self.rights_url,
            "attribution": self.attribution,
            "known_not_before": self.known_not_before.isoformat(),
        }, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


FEB = Release("USDL-24-0148", datetime(2024, 2, 2, 13, 30, tzinfo=timezone.utc),
              "https://www.bls.gov/news.release/archives/empsit_02022024.htm")
MAR = Release("USDL-24-0451", datetime(2024, 3, 8, 13, 30, tzinfo=timezone.utc),
              "https://www.bls.gov/news.release/archives/empsit_03082024.htm")
APR = Release("USDL-24-0629", datetime(2024, 4, 5, 12, 30, tzinfo=timezone.utc),
              "https://www.bls.gov/news.release/archives/empsit_04052024.htm")
FACTS = (
    PayrollFact(FEB, "2024-01", 353000, "initial", "Establishment Survey Data; opening estimate"),
    PayrollFact(MAR, "2024-01", 229000, "first_revision", "Establishment Survey Data; monthly revisions"),
    PayrollFact(APR, "2024-01", 256000, "second_revision", "Establishment Survey Data; monthly revisions"),
    PayrollFact(MAR, "2024-02", 275000, "initial", "Establishment Survey Data; opening estimate"),
    PayrollFact(APR, "2024-02", 270000, "first_revision", "Establishment Survey Data; monthly revisions"),
    PayrollFact(APR, "2024-03", 303000, "initial", "Establishment Survey Data; opening estimate"),
)
# Bounded replay through the last reviewed release only. No extrapolation after it.
REVIEWED_THROUGH = APR.public_at


def _eligible(series, period, cutoff):
    return tuple(sorted((r for r in FACTS if r.series == series and r.period == period
                         and r.release.public_at <= cutoff), key=lambda r: r.release.public_at))


def publisher_replay(series, period, *, as_of_public):
    """Retrospective original-publisher evidence; no local knowledge claim."""
    cutoff = _utc(as_of_public)
    if cutoff > REVIEWED_THROUGH:
        return None
    rows = _eligible(series, period, cutoff)
    return rows[-1] if rows else None


def local_replay(series, period, *, as_of_public, as_of_known):
    """Require both public time and conservative local review availability."""
    cutoff, known = _utc(as_of_public), _utc(as_of_known)
    if cutoff > REVIEWED_THROUGH:
        return None
    rows = tuple(r for r in _eligible(series, period, cutoff) if r.known_not_before <= known)
    return rows[-1] if rows else None


def revision(series, period, *, as_of_public, as_of_known):
    """Return exact change between two eligible releases, in jobs, not percentages."""
    current = local_replay(series, period, as_of_public=as_of_public, as_of_known=as_of_known)
    if current is None:
        return None
    known = _utc(as_of_known)
    previous = tuple(r for r in _eligible(series, period, current.release.public_at)
                     if r.release.public_at < current.release.public_at and r.known_not_before <= known)
    if not previous:
        return None
    return previous[-1], current, current.change_jobs - previous[-1].change_jobs
