"""Offline economic calendar evidence: planned dates never authorize observations."""
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
import json
import re

from .economic_vintage_prep import _utc

MAX_EVENTS=10000
REVIEW_BOUND=datetime(2026,12,1,tzinfo=timezone.utc)
NOTICE="https://www.bea.gov/news/blog/2026-01-07/economic-release-schedule-updates-gdp-personal-income-and-outlays"
SECOND_NOTICE="https://www.bea.gov/index.php/news/blog/2026-01-15/economic-release-schedule-updates-gdp-personal-income-and-outlays"
ACTUAL="https://bea.gov/news/2026/gdp-advance-estimate-4th-quarter-and-year-2025"
RIGHTS_URL="https://www.bea.gov/help/faq/147"
ADVANCE="bea:gdp:2025-Q4:advance"
SECOND="bea:gdp:2025-Q4:second"


def _id(value):
    return isinstance(value,str) and re.fullmatch(r"[A-Za-z0-9:_-]{1,128}",value) is not None


@dataclass(frozen=True)
class ScheduleEvidence:
    event: str
    revision: str
    state: str
    scheduled_day: date | None
    scheduled_at: datetime | None
    prior_scheduled_day: date | None
    public_not_before: datetime
    known_not_before: datetime
    source: str
    rights: str = "synthetic_only"

    def __post_init__(self):
        if not _id(self.event) or not _id(self.revision):
            raise ValueError("invalid event identity")
        p,k=_utc(self.public_not_before),_utc(self.known_not_before)
        if k<p or self.state not in ("scheduled","rescheduled_pending","cancelled","published"):
            raise ValueError("invalid schedule chronology or state")
        if self.prior_scheduled_day is not None and type(self.prior_scheduled_day) is not date:
            raise ValueError("invalid prior schedule day")
        if self.state in ("scheduled","published"):
            if type(self.scheduled_day) is not date:
                raise ValueError("date required")
            if self.scheduled_at is not None:
                # Reviewed examples use an explicit Eastern offset. A general
                # date-only source need not provide a timezone or exact instant.
                at=_utc(self.scheduled_at)
                if self.scheduled_at.date()!=self.scheduled_day:
                    raise ValueError("schedule local date mismatch")
                if self.state=="published" and (at!=p or self.prior_scheduled_day is not None):
                    raise ValueError("publication must match reviewed public instant")
            elif self.state=="published":
                raise ValueError("explicit publication instant required")
        elif self.scheduled_day is not None or self.scheduled_at is not None:
            raise ValueError("unresolved or cancelled schedule must have no target")
        if not isinstance(self.source,str) or not self.source.strip() or len(self.source)>512:
            raise ValueError("evidence reference required")
        if self.rights!="synthetic_only":
            raise ValueError("only synthetic rules accepted by generic contract")
        object.__setattr__(self,"public_not_before",p)
        object.__setattr__(self,"known_not_before",k)


@dataclass(frozen=True)
class CalendarResult:
    status: str
    evidence: tuple[ScheduleEvidence,...]
    selected: ScheduleEvidence | None

    @property
    def data_availability_verified(self):
        return False


def select_schedule(events,event,*,as_of_public,as_of_known):
    """Select the last eligible evidence, not the latest mutable calendar."""
    p,k=_utc(as_of_public),_utc(as_of_known)
    if not _id(event) or type(events) is not tuple or len(events)>MAX_EVENTS:
        raise ValueError("bounded event collection required")
    if any(not isinstance(e,ScheduleEvidence) for e in events):
        raise ValueError("typed evidence required")
    unique=tuple(dict.fromkeys(e for e in events if e.event==event
                              and e.public_not_before<=p and e.known_not_before<=k))
    ordered=tuple(sorted(unique,key=lambda e:(e.public_not_before,e.revision)))
    if not ordered:
        return CalendarResult("unknown",(),None)
    if (len({e.revision for e in ordered})!=len(ordered)
            or len({e.public_not_before for e in ordered})!=len(ordered)):
        return CalendarResult("conflict_requires_review",ordered,None)
    if any(e.state=="published" for e in ordered[:-1]):
        return CalendarResult("conflict_requires_review",ordered,None)
    latest=ordered[-1]
    status=latest.state
    if status=="scheduled":
        if latest.scheduled_at is not None:
            if _utc(latest.scheduled_at)<=min(p,k):
                status="scheduled_time_elapsed_unverified"
        elif latest.scheduled_day<min(p,k).date():
            status="scheduled_day_elapsed_unverified"
    return CalendarResult(status,ordered,latest)


@dataclass(frozen=True)
class ReviewedBeaNotice:
    event: str
    state: str
    notice_day: date
    prior_day: date | None
    target_day: date | None
    target_at: datetime | None
    source: str
    public_not_before: datetime
    known_not_before: datetime = REVIEW_BOUND
    rights_url: str = RIGHTS_URL
    attribution: str = "U.S. Bureau of Economic Analysis"

    @property
    def record_digest(self):
        # Transcription digest, never claimed to be a document-byte hash.
        return sha256(json.dumps({k:str(v) for k,v in vars(self).items()},
                                 sort_keys=True,separators=(",",":")).encode()).hexdigest()


def utc(y,m,d,h=0,minute=0):
    return datetime(y,m,d,h,minute,tzinfo=timezone.utc)


# Date-only announcements are eligible after their entire UTC calendar day,
# conservative next-day boundary. The original scheduled day is only a
# retrospective fact in the Jan 7 notice; not an invented earlier notice.
BEA_NOTICES=(
    ReviewedBeaNotice(ADVANCE,"scheduled",date(2026,1,7),date(2026,1,29),
                      date(2026,2,20),utc(2026,2,20,13,30),NOTICE,utc(2026,1,8)),
    ReviewedBeaNotice(SECOND,"rescheduled_pending",date(2026,1,7),date(2026,2,26),
                      None,None,NOTICE,utc(2026,1,8)),
    ReviewedBeaNotice(SECOND,"scheduled",date(2026,1,15),date(2026,2,26),
                      date(2026,3,13),utc(2026,3,13,12,30),SECOND_NOTICE,utc(2026,1,16)),
    ReviewedBeaNotice(ADVANCE,"published",date(2026,2,20),None,
                      date(2026,2,20),utc(2026,2,20,13,30),ACTUAL,utc(2026,2,20,13,30)),
)


def bea_notice_replay(event,*,as_of_public,as_of_known):
    """Bounded reviewed notices; no claims about unreviewed subsequent releases."""
    p,k=_utc(as_of_public),_utc(as_of_known)
    # No replay beyond the final reviewed actual publication in this seed.
    if p>utc(2026,2,20,13,30):
        return None
    rows=[r for r in BEA_NOTICES if r.event==event and r.public_not_before<=p
          and r.known_not_before<=k]
    return max(rows,key=lambda r:r.public_not_before,default=None)
