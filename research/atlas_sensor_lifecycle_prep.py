"""Offline synthetic sensor lifecycle contract; no provider or runtime integration."""
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Optional


def _utc(value):
    if (not isinstance(value, datetime) or value.utcoffset() != timedelta(0)):
        raise ValueError("explicit UTC timestamp required")


def _label(value):
    if not isinstance(value, str) or not value.strip() or value != value.strip():
        raise ValueError("nonempty exact identifier required")


@dataclass(frozen=True)
class Product:
    mission: str
    platform: str
    instrument: str
    version: str
    dataset_id: str

    def __post_init__(self):
        for value in (self.mission, self.platform, self.instrument, self.version, self.dataset_id):
            _label(value)


def _product(value):
    if type(value) is not Product:
        raise ValueError("exact product required")
    Product.__post_init__(value)


def _checked(records, expected):
    """Validate the entire input collection before a row can enter a projection."""
    for row in records:
        if type(row) is not expected:
            raise ValueError("unexpected lifecycle record type")
        expected.__post_init__(row)
        yield row


@dataclass(frozen=True)
class Notice:
    product: Product
    revision: int
    evidence: str
    public_at: datetime
    known_at: datetime
    announced_end: Optional[datetime] = None
    observed_end: Optional[datetime] = None

    def __post_init__(self):
        _product(self.product)
        if type(self.revision) is not int or self.revision < 1:
            raise ValueError("positive integer revision required")
        _label(self.evidence)
        for value in (self.public_at, self.known_at):
            _utc(value)
        if self.known_at < self.public_at:
            raise ValueError("public notice cannot be locally acquired earlier")
        for value in (self.announced_end, self.observed_end):
            if value is not None:
                _utc(value)
        if self.observed_end is not None and self.observed_end > self.public_at:
            raise ValueError("observed end cannot be a forecast")


@dataclass(frozen=True)
class Observation:
    product: Product
    evidence: str
    acquired_at: datetime
    public_at: datetime
    known_at: datetime

    def __post_init__(self):
        _product(self.product)
        _label(self.evidence)
        for value in (self.acquired_at, self.public_at, self.known_at):
            _utc(value)
        if not self.acquired_at <= self.public_at <= self.known_at:
            raise ValueError("invalid observation chronology")


@dataclass(frozen=True)
class Lifecycle:
    status: str
    notice: Optional[Notice]
    observations: tuple
    last_observation: Optional[datetime]
    coverage: str = "unknown"


def snapshot(product, notices, observations, *, as_of_public, as_of_known):
    """Return only evidence visible at BOTH cutoffs, never infer live coverage.

    Revisions are complete replacement notices (not patches), numbered from one.
    Missing/conflicting visible revisions or observations after a confirmed end
    result in a review hold. Original immutable inputs are not changed.
    """
    _product(product)
    _utc(as_of_public)
    _utc(as_of_known)
    visible = lambda row: (row.product == product and
                           row.public_at <= as_of_public and row.known_at <= as_of_known)
    n = [row for row in _checked(notices, Notice) if visible(row)]
    o = tuple(sorted(set(row for row in _checked(observations, Observation) if visible(row)),
                     key=lambda row: (row.acquired_at, row.evidence, row.public_at, row.known_at)))
    last = max((row.acquired_at for row in o), default=None)
    revisions = {}
    evidence = {}
    for row in n:
        if ((row.revision in revisions and revisions[row.revision] != row) or
                (row.evidence in evidence and evidence[row.evidence] != row)):
            return Lifecycle("review_hold", None, o, last)
        revisions[row.revision] = row
        evidence[row.evidence] = row
    for row in o:
        if row.evidence in evidence and evidence[row.evidence] != row:
            return Lifecycle("review_hold", None, o, last)
        evidence[row.evidence] = row
    ordered = sorted(revisions.values(), key=lambda row: row.revision)
    if any(row.revision != i for i, row in enumerate(ordered, 1)):
        return Lifecycle("review_hold", None, o, last)
    if any(a.public_at > b.public_at for a, b in zip(ordered, ordered[1:])):
        return Lifecycle("review_hold", None, o, last)
    if not ordered:
        return Lifecycle("unknown", None, o, last)
    latest = ordered[-1]
    if latest.observed_end is not None:
        if last is not None and last > latest.observed_end:
            return Lifecycle("review_hold", latest, o, last)
        return Lifecycle("retirement_observed", latest, o, last)
    if latest.announced_end is not None:
        status = ("announced_end_passed_unconfirmed"
                  if as_of_public >= latest.announced_end
                  else "retirement_announced")
        return Lifecycle(status, latest, o, last)
    return Lifecycle("no_end_in_latest_notice", latest, o, last)


@dataclass(frozen=True)
class ReplacementReview:
    original: Product
    candidate: Product
    public_at: datetime
    known_at: datetime
    availability_evidence: Optional[str] = None
    calibration_evidence: Optional[str] = None
    rights_evidence: Optional[str] = None

    def __post_init__(self):
        _product(self.original)
        _product(self.candidate)
        if self.original == self.candidate:
            raise ValueError("distinct exact products required")
        _utc(self.public_at)
        _utc(self.known_at)
        if self.known_at < self.public_at:
            raise ValueError("invalid review chronology")
        for value in (self.availability_evidence, self.calibration_evidence, self.rights_evidence):
            if value is not None:
                _label(value)


def replacement_review_status(original, candidate, reviews, *, as_of_public, as_of_known):
    """Check caller-attested review references only; never activate a replacement."""
    _utc(as_of_public)
    _utc(as_of_known)
    _product(original)
    _product(candidate)
    if original == candidate:
        raise ValueError("distinct exact products required")
    eligible = set(row for row in _checked(reviews, ReplacementReview) if row.original == original
                   and row.candidate == candidate
                   and row.public_at <= as_of_public and row.known_at <= as_of_known)
    if not eligible:
        return "unreviewed"
    if len(eligible) != 1:
        return "review_hold"
    row = next(iter(eligible))
    if not all((row.availability_evidence, row.calibration_evidence, row.rights_evidence)):
        return "review_incomplete"
    return "references_present_not_verified"
