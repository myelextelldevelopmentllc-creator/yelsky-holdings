"""Validate declared global verification handoffs; not an authorization service."""
from dataclasses import dataclass
import re

GROUPS = frozenset({"python","javascript","registry","browser"})
REVIEW_AREAS = frozenset({"data_accuracy","security_licensing","integration"})
SHA = re.compile(r"[0-9a-f]{40}")
FEATURE = re.compile(r"YEL-[A-Z]+-[0-9]{3}")


def _sha(value):
    if not isinstance(value,str) or not SHA.fullmatch(value):
        raise ValueError("full git SHA required")


def _identifier(value):
    if not isinstance(value,str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,79}",value):
        raise ValueError("bounded identifier required")


def _number(value):
    if type(value) is not int or value < 1:
        raise ValueError("positive identifier required")


@dataclass(frozen=True)
class CheckEvidence:
    group: str
    result: str
    head: str
    base: str
    checkout: str
    run_id: int
    job_id: int

    def __post_init__(self):
        if self.group not in GROUPS or self.result not in ("passed","failed","pending","skipped"):
            raise ValueError("unknown test group or status")
        for value in (self.head,self.base,self.checkout):
            _sha(value)
        _number(self.run_id)
        _number(self.job_id)


@dataclass(frozen=True)
class ReviewEvidence:
    area: str
    reviewer: str
    result: str
    head: str
    base: str
    reference: int

    def __post_init__(self):
        if self.area not in REVIEW_AREAS or self.result not in ("passed","failed","pending"):
            raise ValueError("unknown review scope or status")
        _identifier(self.reviewer)
        _sha(self.head)
        _sha(self.base)
        _number(self.reference)


@dataclass(frozen=True)
class Handoff:
    pr: int
    author: str
    base: str
    head: str
    checkout: str
    feature_ids: tuple[str,...]
    checks: tuple[CheckEvidence,...]
    reviews: tuple[ReviewEvidence,...]
    blockers: tuple[str,...]
    production_requested: bool = False

    def __post_init__(self):
        _number(self.pr)
        _identifier(self.author)
        for value in (self.base,self.head,self.checkout):
            _sha(value)
        for values in (self.feature_ids,self.checks,self.reviews,self.blockers):
            if type(values) is not tuple:
                raise ValueError("immutable tuple required")
        if (not self.feature_ids or any(not isinstance(f,str) or not FEATURE.fullmatch(f)
                for f in self.feature_ids) or len(set(self.feature_ids)) != len(self.feature_ids)):
            raise ValueError("unique registered feature identifiers required")
        if any(not isinstance(c,CheckEvidence) for c in self.checks) or any(
                not isinstance(r,ReviewEvidence) for r in self.reviews):
            raise ValueError("typed evidence required")
        if any(not isinstance(b,str) or not b.strip() or len(b)>300 for b in self.blockers):
            raise ValueError("bounded blocker descriptions required")
        if type(self.production_requested) is not bool:
            raise ValueError("explicit production flag required")


def assess(handoff, *, current_base, current_head, verified_checkout, registered_features):
    """Return deterministic deficiencies, never certify GitHub identity or CI.

    Callers must obtain current refs, checkout and registered features from
    independent repository evidence. Test and review claims require external
    corroboration; a structurally complete manifest is not a merge approval.
    """
    if not isinstance(handoff,Handoff):
        raise ValueError("typed handoff required")
    for value in (current_base,current_head,verified_checkout):
        _sha(value)
    if not isinstance(registered_features,(set,frozenset)):
        raise ValueError("explicit registry set required")
    problems = []
    if handoff.base != current_base:
        problems.append("stale_base")
    if handoff.head != current_head:
        problems.append("stale_head")
    if handoff.checkout != verified_checkout:
        problems.append("checkout_mismatch")
    if not set(handoff.feature_ids) <= registered_features:
        problems.append("unregistered_feature")
    for group in sorted(GROUPS):
        rows = [c for c in handoff.checks if c.group == group]
        if len(rows) != 1:
            problems.append("missing_or_ambiguous_check:"+group)
        elif (rows[0].result != "passed" or
              (rows[0].head,rows[0].base,rows[0].checkout) !=
              (handoff.head,handoff.base,handoff.checkout)):
            problems.append("failed_or_stale_check:"+group)
    for area in sorted(REVIEW_AREAS):
        rows = [r for r in handoff.reviews if r.area == area]
        if len(rows) != 1:
            problems.append("missing_or_ambiguous_review:"+area)
        elif (rows[0].result != "passed" or rows[0].reviewer.casefold() == handoff.author.casefold()
              or (rows[0].head,rows[0].base) != (handoff.head,handoff.base)):
            problems.append("failed_stale_or_self_review:"+area)
    if handoff.blockers:
        problems.append("declared_blockers")
    if handoff.production_requested:
        problems.append("production_out_of_scope")
    return {"status":"evidence_complete_unverified" if not problems else "blocked",
            "problems":tuple(problems),
            "merge_authorized":False,"production_authorized":False}
