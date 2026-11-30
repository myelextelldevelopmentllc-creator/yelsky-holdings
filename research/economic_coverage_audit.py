"""Coverage audit of the existing synthetic economic vintage book.

No provider access, global denominator inference, or production scoring.
"""
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, Context, ROUND_HALF_EVEN
import re
from .economic_vintage_prep import Indicator, VintageBook, _utc

MAX_CELLS=100000
STATES=("reported","not_reported","not_available","classification_conflict","aggregate_excluded")


@dataclass(frozen=True)
class CohortMember:
    economy: str
    kind: str
    evidence: str

    def __post_init__(self):
        if (not isinstance(self.economy,str) or not self.economy.strip()
                or self.kind not in ("economy","territory","aggregate")
                or not isinstance(self.evidence,str) or not self.evidence.strip()):
            raise ValueError("explicit fixture geography and evidence required")


@dataclass(frozen=True)
class Cell:
    economy: str
    period: str
    state: str
    release_id: str | None = None
    public_at: datetime | None = None
    known_at: datetime | None = None
    digest: str | None = None


@dataclass(frozen=True)
class Coverage:
    indicator: Indicator
    cohort: tuple[CohortMember,...]
    periods: tuple[str,...]
    as_of_public: datetime
    as_of_known: datetime
    cells: tuple[Cell,...]

    @property
    def counts(self):
        return {s:sum(c.state==s for c in self.cells) for s in STATES}

    @property
    def denominator(self):
        return sum(m.kind!="aggregate" for m in self.cohort)*len(self.periods)

    @property
    def coverage_fraction(self):
        return (self.counts["reported"],self.denominator)

    @property
    def coverage_rate(self):
        numerator,denominator=self.coverage_fraction
        if denominator==0:
            return None
        ctx=Context(prec=28,rounding=ROUND_HALF_EVEN,Emin=-999999,Emax=999999,traps=[])
        return ctx.divide(Decimal(numerator),Decimal(denominator))

    @property
    def worldwide_coverage_verified(self):
        return False


def audit_coverage(book, indicator, cohort, periods, *, as_of_public, as_of_known):
    """Measure exact requested grid; no freshness inference from historical dates.

    Cohort membership is a supplied synthetic assumption, not authoritative
    historical country membership. Aggregates excluded even with no release.
    Conflicting row classification is quarantined, not silently dropped.
    """
    public,known=_utc(as_of_public),_utc(as_of_known)
    if not isinstance(book,VintageBook) or not isinstance(indicator,Indicator):
        raise ValueError("typed vintage book and indicator required")
    if (type(cohort) is not tuple or not cohort
            or any(not isinstance(c,CohortMember) for c in cohort)
            or len({c.economy for c in cohort})!=len(cohort)):
        raise ValueError("explicit unique fixture cohort required")
    pattern=r"[0-9]{4}" if indicator.frequency=="annual" else r"[0-9]{4}-Q[1-4]"
    if (type(periods) is not tuple or not periods
            or any(not isinstance(p,str) or not re.fullmatch(pattern,p)
                   or int(p[:4])==0 for p in periods)
            or len(set(periods))!=len(periods) or len(cohort)*len(periods)>MAX_CELLS):
        raise ValueError("bounded unique period grid required")
    # Select only complete calendar periods at both cutoffs; future cells are
    # not missing historical observations.
    for p in periods:
        q=4 if indicator.frequency=="annual" else int(p[-1])
        month,day=((3,31),(6,30),(9,30),(12,31))[q-1]
        if date(int(p[:4]),month,day)>=min(public,known).date():
            raise ValueError("period not yet complete at both cutoffs")
    cells=[]
    for c in cohort:
        for p in periods:
            row=book.select(indicator,c.economy,p,as_of_public=public,as_of_known=known)
            if c.kind=="aggregate":
                if row is not None and row.alias.kind!="aggregate":
                    raise ValueError("aggregate declaration conflicts with eligible release")
                cells.append(Cell(c.economy,p,"aggregate_excluded"))
                continue
            if row is None:
                cells.append(Cell(c.economy,p,"not_available"))
                continue
            status=("classification_conflict" if row.alias.kind!=c.kind else
                    "not_reported" if row.value is None else "reported")
            cells.append(Cell(c.economy,p,status,row.release_id,_utc(row.public_at),
                              _utc(row.known_at),row.digest))
    return Coverage(indicator,cohort,periods,public,known,tuple(cells))
