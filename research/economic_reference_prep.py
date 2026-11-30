"""Synthetic, bitemporal geography reference snapshots. No provider access."""
from dataclasses import dataclass
from datetime import date, datetime
from .economic_vintage_prep import Alias, Geography, _day, _text, _utc


@dataclass(frozen=True)
class Membership:
    economy: str
    group: str
    start: date
    end: date | None
    member: bool
    evidence: str

    def __post_init__(self):
        _text(self.economy, self.group, self.evidence)
        if self.economy == self.group or type(self.member) is not bool:
            raise ValueError("explicit non-self membership assertion required")
        _day(self.start)
        if self.end is not None:
            _day(self.end)
            if self.end <= self.start:
                raise ValueError("invalid membership interval")


def _active(row, at):
    return row.start <= at and (row.end is None or at < row.end)


def _overlaps(a, b):
    return (a.end is None or b.start < a.end) and (b.end is None or a.start < b.end)


@dataclass(frozen=True)
class ReferenceEdition:
    """Complete replacement of one reviewed synthetic reference fixture, not a world universe."""
    edition: str
    public_at: datetime
    known_at: datetime
    aliases: tuple[Alias, ...]
    memberships: tuple[Membership, ...]
    evidence: str
    rights: str = "synthetic_only"

    def __post_init__(self):
        _text(self.edition, self.evidence)
        if self.rights != "synthetic_only" or _utc(self.known_at) < _utc(self.public_at):
            raise ValueError("synthetic rights and valid chronology required")
        if type(self.aliases) is not tuple or type(self.memberships) is not tuple:
            raise ValueError("immutable fixture tuples required")
        if any(not isinstance(a, Alias) for a in self.aliases) or any(
                not isinstance(m, Membership) for m in self.memberships):
            raise ValueError("typed reference records required")
        Geography(self.aliases)
        groups = {}
        for m in dict.fromkeys(self.memberships):
            key = (m.economy, m.group)
            for prev in groups.setdefault(key, []):
                if _overlaps(m, prev):
                    raise ValueError("ambiguous membership intervals")
            groups[key].append(m)


@dataclass(frozen=True)
class ReferenceBook:
    editions: tuple[ReferenceEdition, ...]

    def __post_init__(self):
        if type(self.editions) is not tuple:
            raise ValueError("immutable edition tuple required")
        by_id, by_time = {}, {}
        for e in self.editions:
            if by_id.setdefault(e.edition, e) != e or by_time.setdefault(_utc(e.public_at), e) != e:
                raise ValueError("ambiguous reference edition")

    def select(self, *, as_of_public, as_of_known):
        public, known = _utc(as_of_public), _utc(as_of_known)
        return max((e for e in self.editions if _utc(e.public_at) <= public
                    and _utc(e.known_at) <= known), key=lambda e: _utc(e.public_at), default=None)

    def resolve(self, source, code, at, *, as_of_public, as_of_known):
        _day(at)
        e = self.select(as_of_public=as_of_public, as_of_known=as_of_known)
        return Geography(e.aliases).resolve(source, code, at) if e else None

    def membership(self, economy, group, at, *, as_of_public, as_of_known):
        """Return status and evidence; absence never means nonmembership."""
        _day(at)
        e = self.select(as_of_public=as_of_public, as_of_known=as_of_known)
        if e is None:
            return "unknown", None
        kinds = {a.kind for a in e.aliases if a.economy == economy and _active(a, at)}
        if not kinds or kinds == {"aggregate"}:
            return "unknown", None
        if not any(a.economy == group and a.kind == "aggregate" and _active(a, at)
                   for a in e.aliases):
            return "unknown", None
        m = next((m for m in e.memberships if m.economy == economy and m.group == group
                  and _active(m, at)), None)
        return ("member" if m.member else "nonmember", m) if m else ("unknown", None)
