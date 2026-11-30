"""Offline synthetic Stage 3 contract; no network, storage, or production wiring."""
from dataclasses import dataclass
from datetime import date, datetime, timezone
from decimal import Decimal
from collections import Counter
import re


def _text(*values):
    if any(not isinstance(v, str) or not v.strip() for v in values):
        raise ValueError("required nonempty metadata")


def _day(value):
    if type(value) is not date:
        raise ValueError("date required")


def _utc(value):
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise ValueError("timezone-aware timestamp required")
    return value.astimezone(timezone.utc)


@dataclass(frozen=True)
class Alias:
    source: str
    code: str
    economy: str
    kind: str
    start: date
    end: date | None
    evidence: str

    def __post_init__(self):
        _text(self.source, self.code, self.economy, self.evidence)
        if self.kind not in {"economy", "territory", "aggregate"}:
            raise ValueError("explicit geographic type required")
        _day(self.start)
        if self.end is not None:
            _day(self.end)
            if self.end <= self.start:
                raise ValueError("invalid half-open interval")


class Geography:
    """Reviewed fixture aliases; no inference from code length or name."""
    def __init__(self, aliases):
        self.aliases = tuple(dict.fromkeys(aliases))
        groups = {}
        economies = {}
        for a in self.aliases:
            for b in economies.setdefault(a.economy, []):
                if (a.kind != b.kind and (a.end is None or b.start < a.end)
                        and (b.end is None or a.start < b.end)):
                    raise ValueError("conflicting geographic classifications")
            economies[a.economy].append(a)
            group = groups.setdefault((a.source, a.code), [])
            for b in group:
                if ((a.end is None or b.start < a.end)
                        and (b.end is None or a.start < b.end)):
                    raise ValueError("overlapping alias intervals")
            group.append(a)

    def resolve(self, source, code, at):
        _day(at)
        return next((a for a in self.aliases if a.source == source
                     and a.code == code and a.start <= at
                     and (a.end is None or at < a.end)), None)


@dataclass(frozen=True)
class Indicator:
    source: str
    dataset: str
    code: str
    version: str
    frequency: str
    unit: str
    scale: int
    basis: str
    currency: str | None
    definition: str

    def __post_init__(self):
        _text(self.source, self.dataset, self.code, self.version, self.unit,
              self.basis, self.definition)
        if self.frequency not in {"annual", "quarterly"}:
            raise ValueError("unsupported frequency")
        if type(self.scale) is not int or not -12 <= self.scale <= 12:
            raise ValueError("unsupported decimal scale")
        if self.currency is not None and not re.fullmatch(r"[A-Z]{3}", self.currency):
            raise ValueError("invalid currency notation")


@dataclass(frozen=True)
class Vintage:
    indicator: Indicator
    alias: Alias
    period: str
    release_id: str
    public_at: datetime
    known_at: datetime
    value: Decimal | None
    missing_reason: str | None
    evidence: str
    digest: str
    rights: str = "synthetic_only"

    def __post_init__(self):
        _text(self.period, self.release_id, self.evidence, self.digest)
        if self.rights != "synthetic_only":
            raise ValueError("only synthetic fixture rights accepted")
        if not re.fullmatch(r"[0-9a-f]{64}", self.digest):
            raise ValueError("SHA-256 evidence digest required")
        if self.indicator.source != self.alias.source:
            raise ValueError("source mismatch")
        pattern = r"[0-9]{4}" if self.indicator.frequency == "annual" else r"[0-9]{4}-Q[1-4]"
        if not re.fullmatch(pattern, self.period):
            raise ValueError("invalid period")
        year = int(self.period[:4])
        quarter = 4 if self.indicator.frequency == "annual" else int(self.period[-1])
        month, day = [(3,31), (6,30), (9,30), (12,31)][quarter-1]
        end = date(year, month, day)
        if not (self.alias.start <= end and (self.alias.end is None or end < self.alias.end)):
            raise ValueError("alias not valid at period end")
        public, known = _utc(self.public_at), _utc(self.known_at)
        if public.date() < end or known < public:
            raise ValueError("invalid release/retrieval chronology")
        if self.value is None:
            _text(self.missing_reason)
        elif not isinstance(self.value, Decimal) or not self.value.is_finite() or self.missing_reason is not None:
            raise ValueError("finite Decimal or explicit missingness required")


class VintageBook:
    """Immutable snapshot with independent public and local-knowledge cutoffs."""
    def __init__(self, geography, rows):
        accepted = {}
        definitions = {}
        release_ids = {}
        for row in rows:
            i = row.indicator
            ik = (i.source, i.dataset, i.code, i.version)
            if definitions.setdefault(ik, i) != i:
                raise ValueError("conflicting versioned indicator definition")
            year = int(row.period[:4])
            quarter = 4 if i.frequency == "annual" else int(row.period[-1])
            month, day = [(3,31), (6,30), (9,30), (12,31)][quarter-1]
            if geography.resolve(row.alias.source, row.alias.code, date(year,month,day)) != row.alias:
                raise ValueError("unreviewed geography alias")
            series = (ik, row.alias.economy, row.period)
            rid = (series, row.release_id)
            if release_ids.setdefault(rid, row) != row:
                raise ValueError("conflicting release identity")
            key = (series, _utc(row.public_at))
            if accepted.setdefault(key, row) != row:
                raise ValueError("ambiguous same-time releases")
        self._rows = tuple(accepted.values())

    def select(self, indicator, economy, period, *, as_of_public, as_of_known):
        public, known = _utc(as_of_public), _utc(as_of_known)
        eligible = (r for r in self._rows if r.indicator == indicator
                    and r.alias.economy == economy and r.period == period
                    and _utc(r.public_at) <= public and _utc(r.known_at) <= known)
        return max(eligible, key=lambda r: _utc(r.public_at), default=None)

    def comparison(self, indicator, period, cohort, *, as_of_public, as_of_known):
        """Explicit reviewed cohort, never a worldwide denominator or a score."""
        _utc(as_of_public)
        _utc(as_of_known)
        cohort = tuple(cohort)
        if len(set(cohort)) != len(cohort):
            raise ValueError("duplicate cohort economy")
        counts = Counter()
        result = {}
        for economy in cohort:
            row = self.select(indicator, economy, period, as_of_public=as_of_public,
                              as_of_known=as_of_known)
            if row is None:
                status = "not_available"
            elif row.alias.kind == "aggregate":
                status = "aggregate_excluded"
            elif row.value is None:
                status = "not_reported"
            else:
                status = "reported"
            counts[status] += 1
            result[economy] = (status, row if status != "aggregate_excluded" else None)
        return {"requested": len(cohort), "counts": dict(counts), "rows": result}
