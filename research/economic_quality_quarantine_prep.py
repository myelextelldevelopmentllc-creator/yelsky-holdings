"""Offline discrepancy review disposition using existing synthetic comparison engine."""
from dataclasses import dataclass
from datetime import datetime
from .economic_discrepancy_prep import compare, Discrepancy
from .economic_vintage_prep import _utc


@dataclass(frozen=True)
class ReviewDisposition:
    status: str
    reason: str
    comparison: Discrepancy
    as_of_public: datetime
    as_of_known: datetime

    @property
    def production_eligible(self):
        return False


def review_pair(book,rule,economy,period,*,as_of_public,as_of_known):
    """Recompute the selected pair; never mutate, remove or replace observations.

    Review flag only, not persistent quarantine or authorization. A passing
    comparison does not establish accuracy, independent upstream sources, rights,
    or production readiness.
    """
    p,k=_utc(as_of_public),_utc(as_of_known)
    d=compare(book,rule,economy,period,as_of_public=p,as_of_known=k)
    if d.status=="within_tolerance":
        status="no_discrepancy_in_fixture"
    elif d.status in ("discrepancy_requires_review","geography_incompatible","release_gap_requires_review"):
        status="hold_pair_for_review"
    else:
        status="insufficient_evidence"
    return ReviewDisposition(status,d.status,d,p,k)
