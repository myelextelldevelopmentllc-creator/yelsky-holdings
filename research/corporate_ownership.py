"""Offline typed corporate ownership/control projection (YEL-EQUITY-034).

Uses existing graph node IDs, Evidence and Review semantics. Generic legacy
'owns' edges never become typed ownership claims automatically. No ingestion,
identity creation, persistence, or production integration.
"""
from dataclasses import dataclass, asdict, replace
from hashlib import sha256
import json
from datetime import date
from decimal import Decimal, InvalidOperation
from .relationship_evidence import Evidence, Review, instant, required, snapshot

SHARE_SCOPES={"direct_equity","indirect_equity","direct_voting","indirect_voting"}
CONTROL_SCOPES={"direct_control","indirect_control"}
SCOPES=SHARE_SCOPES|CONTROL_SCOPES|{"subsidiary_listing"}
EVENT_TYPES={"acquisition","divestiture","control_acquired","control_lost"}


def _date(value):
    if not isinstance(value,str):
        raise ValueError("observation_date_required")
    d=date.fromisoformat(value)
    if d.isoformat()!=value:
        raise ValueError("canonical_observation_date_required")
    return d


def _share(value):
    if value is None:
        return None
    if type(value) not in (str,int,Decimal):
        raise ValueError("exact_percentage_required")
    try:
        d=Decimal(value)
    except (InvalidOperation,ValueError):
        raise ValueError("invalid_percentage") from None
    if not d.is_finite() or not 0<=d<=100:
        raise ValueError("invalid_percentage")
    return d


def _binding(kind,record):
    # Use exact reviewed metadata, including classification and denominator.
    # Decimal is represented as text, not a binary floating-point value.
    return kind+":"+sha256(json.dumps(asdict(record),sort_keys=True,separators=(",",":"),
        ensure_ascii=True,default=str).encode()).hexdigest()


@dataclass(frozen=True)
class OwnershipClaim:
    evidence: Evidence
    scope: str
    identity_review_reference: str
    rights_reference: str
    basis: str | None = None
    percent: str | int | Decimal | None = None
    as_of_date: str | None = None

    def __post_init__(self):
        if not isinstance(self.evidence,Evidence) or self.evidence.kind!="owns" or self.scope not in SCOPES:
            raise ValueError("typed_ownership_evidence_required")
        required(self.identity_review_reference,self.rights_reference)
        if self.scope in SHARE_SCOPES:
            required(self.basis)
            if _share(self.percent)==0 and self.evidence.polarity=="supports":
                raise ValueError("zero_not_positive_ownership")
            if self.evidence.polarity=="contradicts" and self.percent is not None:
                raise ValueError("contradiction_not_percentage")
        elif self.basis is not None or self.percent is not None:
            raise ValueError("percentage_requires_equity_or_voting_basis")
        if self.as_of_date is not None:
            if self.evidence.effective_from is not None or self.evidence.effective_until is not None:
                raise ValueError("point_observation_not_interval")
            if _date(self.as_of_date)>instant(self.evidence.public_at).date():
                raise ValueError("future_point_observation")
        if self.scope=="subsidiary_listing" and self.as_of_date is None:
            raise ValueError("subsidiary_listing_requires_point_observation")

    @property
    def review_id(self):
        return _binding('ownership',self)

    @property
    def key(self):
        return self.evidence.source,self.evidence.target,self.scope,self.basis


def project(claims,reviews,*,public_cutoff,knowledge_cutoff,effective_at,
            observation_date=None):
    """Dated typed claims, with point observations distinct from active intervals.

    Each typed claim must have its own evidence ID reviewed as that exact
    classification, not an inherited review of a generic legacy edge.
    No assertion of complete ownership, legal control, or ultimate parent
    from missing records. Percentages are on a disclosed 0–100 basis.
    """
    public,knowledge,effective=map(instant,(public_cutoff,knowledge_cutoff,effective_at))
    point=_date(observation_date) if observation_date is not None else None
    unique={}
    for c in claims:
        if c.evidence.evidence_id in unique and unique[c.evidence.evidence_id]!=c:
            raise ValueError("conflicting_typed_evidence_id")
        unique[c.evidence.evidence_id]=c
    # The existing projection handles immutable events and revocations.
    # Group each claim independently so one scope cannot confirm another.
    by_id={}
    bindings={c.review_id:c.evidence.evidence_id for c in unique.values()}
    for review in reviews:
        if instant(review.known_at)>knowledge:
            continue
        if review.evidence_id not in bindings:
            raise ValueError("review_without_typed_evidence")
        eid=bindings[review.evidence_id]
        by_id.setdefault(eid,[]).append(replace(review,evidence_id=eid))
    # Duplicate event IDs across claims are invalid even when evaluated separately.
    events={}
    for group in by_id.values():
        for event in group:
            if event.event_id in events and events[event.event_id]!=event:
                raise ValueError("conflicting_immutable_id")
            events[event.event_id]=event
    groups={}
    for c in unique.values():
        e=c.evidence
        if instant(e.public_at)>public or instant(e.known_at)>knowledge:
            continue
        projected=snapshot([e],by_id.get(e.evidence_id,[]),public_cutoff=public_cutoff,
                           knowledge_cutoff=knowledge_cutoff,effective_at=effective_at)
        audit=projected[e.key]["evidence"][0]
        timing=audit["timing"]
        if c.as_of_date is not None:
            timing="point_observed" if point==_date(c.as_of_date) else "other_point"
        groups.setdefault(c.key,[]).append(dict(
            evidence_id=e.evidence_id,typed_review_id=c.review_id,source_url=e.url,label=e.label,
            identity_review_reference=c.identity_review_reference,rights_reference=c.rights_reference,
            public_at=e.public_at,known_at=e.known_at,review_known_at=audit["review_known_at"],
            decision=audit["decision"],polarity=e.polarity,timing=timing,
            as_of_date=c.as_of_date,effective_from=e.effective_from,effective_until=e.effective_until,
            percent=_share(c.percent)))
    result={}
    for key,rows in groups.items():
        def summarize(timing):
            applicable=[r for r in rows if r["timing"]==timing and r["decision"]=="confirmed"]
            supports=[r for r in applicable if r["polarity"]=="supports"]
            contradicts=[r for r in applicable if r["polarity"]=="contradicts"]
            values={r["percent"] for r in supports if r["percent"] is not None}
            if (supports and contradicts) or len(values)>1:
                return "conflicting",None
            if supports:
                return "confirmed",next(iter(values)) if values else None
            if contradicts:
                return "contradicted",None
            return "not_established",None
        status,percent=summarize("within_interval")
        observed,observed_percent=summarize("point_observed")
        result[key]=dict(status=status,percent=percent,point_status=observed,
                         point_percent=observed_percent,
                         evidence=sorted(rows,key=lambda r:r["evidence_id"]))
    return result


def hierarchy(graph,*,focal,scope="direct_control",direction="descendants",max_depth=6,max_steps=10000):
    """Unique-node reachability, explicit cycles, no percentage multiplication.

    Only active, confirmed direct control/equity links qualify. An indirect
    disclosure or subsidiary point listing is not a direct traversal edge.
    Reachable entities are not a complete group or inferred ultimate owners.
    """
    required(focal)
    if scope not in ("direct_control","direct_equity","direct_voting"):
        raise ValueError("direct_hierarchy_scope_required")
    if direction not in ("ancestors","descendants"):
        raise ValueError("invalid_direction")
    if type(max_depth) is not int or not 1<=max_depth<=12 or type(max_steps) is not int or not 1<=max_steps<=100000:
        raise ValueError("invalid_traversal_budget")
    adjacency={}
    # A conflicting class must not be used to infer the existence of an edge.
    # Other independently confirmed classes can still support reachability.
    for (owner,owned,kind,basis),item in graph.items():
        if kind!=scope or item["status"]!="confirmed":
            continue
        a,b=(owner,owned) if direction=="descendants" else (owned,owner)
        adjacency.setdefault(a,set()).add(b)
    reached=set(); links=set(); paths=[]; cycles=[]; steps=0; truncated=False
    depth_limited=False
    def visit(path):
        nonlocal steps,truncated,depth_limited
        neighbors=sorted(adjacency.get(path[-1],()))
        if len(path)-1==max_depth:
            depth_limited |= bool(neighbors)
            return
        for n in neighbors:
            if steps>=max_steps:
                truncated=True
                return
            steps+=1
            if n in path:
                cycles.append(path+(n,))
                continue
            reached.add(n); links.add((path[-1],n)); paths.append(path+(n,))
            visit(path+(n,))
            if truncated:
                return
    visit((focal,))
    return dict(entities=sorted(reached),unique_count=len(reached),links=sorted(links),
                paths=paths,cycles=cycles,steps=steps,truncated=truncated,
                depth_limited=depth_limited,ultimate_parent=None,aggregate_ownership_percent=None)


@dataclass(frozen=True)
class CorporateEvent:
    """Explicit reviewed event observation, never inferred from listing absence."""
    evidence: Evidence
    event_type: str
    event_date: str
    identity_review_reference: str
    rights_reference: str

    @property
    def review_id(self):
        return _binding('corporate-event',self)

    def __post_init__(self):
        if not isinstance(self.evidence,Evidence) or self.evidence.kind!="owns" or self.event_type not in EVENT_TYPES:
            raise ValueError("invalid_corporate_event")
        required(self.identity_review_reference,self.rights_reference)
        if self.evidence.effective_from is not None or self.evidence.effective_until is not None:
            raise ValueError("event_not_ownership_interval")
        if _date(self.event_date)>instant(self.evidence.public_at).date():
            raise ValueError("future_event_not_completed")


def event_history(events,reviews,*,public_cutoff,knowledge_cutoff,through_date):
    """Explicit completed-event history; does not synthesize ownership intervals."""
    public,knowledge=map(instant,(public_cutoff,knowledge_cutoff))
    through=_date(through_date)
    unique={}
    for event in events:
        eid=event.evidence.evidence_id
        if eid in unique and unique[eid]!=event:
            raise ValueError("conflicting_event_evidence_id")
        unique[eid]=event
    by_id={}; by_event_id={}
    bindings={event.review_id:eid for eid,event in unique.items()}
    for review in reviews:
        if instant(review.known_at)>knowledge:
            continue
        if review.evidence_id not in bindings:
            raise ValueError("review_without_event_evidence")
        if review.event_id in by_event_id and by_event_id[review.event_id]!=review:
            raise ValueError("conflicting_immutable_id")
        by_event_id[review.event_id]=review
        eid=bindings[review.evidence_id]
        by_id.setdefault(eid,[]).append(replace(review,evidence_id=eid))
    groups={}
    for eid,event in unique.items():
        e=event.evidence
        if _date(event.event_date)>through or instant(e.public_at)>public or instant(e.known_at)>knowledge:
            continue
        view=snapshot([e],by_id.get(eid,[]),public_cutoff=public_cutoff,knowledge_cutoff=knowledge_cutoff,
                      effective_at=knowledge_cutoff)
        row=view[e.key]["evidence"][0]
        if row["decision"]=="confirmed":
            key=(e.source,e.target,event.event_type,event.event_date)
            groups.setdefault(key,[]).append(dict(evidence_id=eid,typed_review_id=event.review_id,polarity=e.polarity,url=e.url,
                public_at=e.public_at,known_at=e.known_at,review_known_at=row["review_known_at"],
                identity_review_reference=event.identity_review_reference,rights_reference=event.rights_reference))
    result=[]
    for key,rows in sorted(groups.items()):
        polarities={r["polarity"] for r in rows}
        status="conflicting" if len(polarities)>1 else "confirmed" if "supports" in polarities else "contradicted"
        result.append(dict(source=key[0],target=key[1],event_type=key[2],event_date=key[3],
                           status=status,evidence=sorted(rows,key=lambda r:r["evidence_id"])))
    return result
