"""Synthetic international filing revision evidence; no provider or canonical integration."""
from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256
import re

MAX_EVENTS = 10000
MAX_EVIDENCE_BYTES = 65536
PATTERNS = {"edinet": (r"E[0-9]{5}", r"S[A-Z0-9]{7}"),
            "opendart": (r"[0-9]{8}", r"[0-9]{14}")}


def _clock(value):
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise ValueError("aware timestamp required")
    return value.astimezone(timezone.utc)


def _match(value, pattern):
    return isinstance(value,str) and re.fullmatch(pattern,value) is not None


@dataclass(frozen=True)
class Family:
    provider: str
    issuer: str
    review_key: str

    def __post_init__(self):
        if (not isinstance(self.provider,str) or self.provider not in PATTERNS
                or not _match(self.issuer,PATTERNS[self.provider][0])
                or not _match(self.review_key,r"[A-Za-z0-9:_-]{1,128}")):
            raise ValueError("invalid source family")


@dataclass(frozen=True)
class Event:
    family: Family
    event_id: str
    document: str
    kind: str
    parent: str | None
    public_at: datetime
    known_at: datetime
    evidence: str
    evidence_sha256: str
    rights: str = "synthetic_only"

    def __post_init__(self):
        if not isinstance(self.family,Family):
            raise ValueError("typed source family required")
        pattern=PATTERNS[self.family.provider][1]
        if (not _match(self.event_id,r"[A-Za-z0-9:_-]{1,128}")
                or not _match(self.document,pattern)
                or self.kind not in ("original","amendment","withdrawal")
                or (self.kind=="original" and self.parent is not None)
                or (self.kind!="original" and not _match(self.parent,pattern))
                or (self.kind=="amendment" and self.document==self.parent)
                or (self.kind=="withdrawal" and self.document!=self.parent)):
            raise ValueError("invalid event linkage")
        public,known=_clock(self.public_at),_clock(self.known_at)
        if known<public:
            raise ValueError("knowledge before public evidence")
        if (self.rights!="synthetic_only" or not isinstance(self.evidence,str)
                or not self.evidence.strip() or len(self.evidence)>512
                or not _match(self.evidence_sha256,r"[0-9a-f]{64}")):
            raise ValueError("synthetic evidence required")
        object.__setattr__(self,"public_at",public)
        object.__setattr__(self,"known_at",known)

    @classmethod
    def from_fixture(cls,family,event_id,document,kind,parent,public_at,known_at,
                     evidence,raw,*,rights="synthetic_only"):
        if type(raw) is not bytes or not 0<len(raw)<=MAX_EVIDENCE_BYTES:
            raise ValueError("bounded evidence fixture required")
        return cls(family,event_id,document,kind,parent,public_at,known_at,
                   evidence,sha256(raw).hexdigest(),rights)


@dataclass(frozen=True)
class Decision:
    status: str
    document: str | None
    evidence: tuple[Event,...]

    @property
    def production_eligible(self):
        return False


@dataclass(frozen=True)
class RevisionBook:
    events: tuple[Event,...]

    def __post_init__(self):
        if (type(self.events) is not tuple or len(self.events)>MAX_EVENTS
                or any(not isinstance(e,Event) for e in self.events)):
            raise ValueError("bounded immutable event collection required")
        ids={}
        unique=[]
        for e in self.events:
            key=(e.family.provider,e.event_id)
            if key in ids:
                if ids[key]!=e:
                    raise ValueError("conflicting event identity")
                continue
            ids[key]=e
            unique.append(e)
        object.__setattr__(self,"events",tuple(unique))

    def resolve(self,family,*,as_of_public,as_of_known):
        """Resolve only eligible reviewed evidence, not complete provider history.

        A withdrawal blocks the whole family; restorations, partial amendments
        and correction-of-evidence require separate review and are not inferred.
        """
        if not isinstance(family,Family):
            raise ValueError("typed family required")
        public,known=_clock(as_of_public),_clock(as_of_known)
        rows=tuple(sorted((e for e in self.events if e.family==family
                           and e.public_at<=public and e.known_at<=known),
                          key=lambda e:(e.public_at,e.event_id)))
        if not rows:
            return Decision("unknown",None,())
        def unresolved():
            return Decision("unresolved",None,rows)
        # A document assigned to two eligible families cannot establish identity.
        docs={d for e in rows for d in (e.document,e.parent) if d is not None}
        conflicts=tuple(e for e in self.events if e.family.provider==family.provider
                        and e.family!=family and (e.document in docs or e.parent in docs)
                        and e.public_at<=public and e.known_at<=known)
        if conflicts:
            return Decision("unresolved",None,tuple(sorted(rows+conflicts,
                            key=lambda e:(e.public_at,e.event_id))))
        current=None
        seen=set()
        last=None
        withdrawn=False
        for e in rows:
            if last is not None and e.public_at<=last:
                return unresolved()
            last=e.public_at
            if e.kind=="original":
                if current is not None or withdrawn:
                    return unresolved()
                current=e.document
                seen.add(current)
            elif e.kind=="amendment":
                if withdrawn or e.parent!=current or e.document in seen:
                    return unresolved()
                current=e.document
                seen.add(current)
            else:
                if withdrawn or e.parent not in seen:
                    return unresolved()
                withdrawn=True
        if withdrawn:
            return Decision("withdrawn",None,rows)
        if current is None:
            return unresolved()
        return Decision("reviewed_fixture_candidate",current,rows)
