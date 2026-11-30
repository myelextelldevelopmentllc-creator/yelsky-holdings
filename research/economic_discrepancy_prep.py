"""Synthetic cross-source economic discrepancy review, not a source truth ranking."""
from dataclasses import dataclass
from datetime import datetime, date, timedelta
from decimal import Decimal
from fractions import Fraction
import re

from .economic_vintage_prep import Indicator, Vintage, VintageBook, _utc

MAX_DIGITS=100
MAX_EXPONENT=100


def _number(value):
    if (not isinstance(value,Decimal) or not value.is_finite()
            or len(value.as_tuple().digits)>MAX_DIGITS
            or abs(value.as_tuple().exponent)>MAX_EXPONENT):
        raise ValueError("bounded finite Decimal required")
    return Fraction(value)


@dataclass(frozen=True)
class ComparisonRule:
    left: Indicator
    right: Indicator
    evidence: str
    public_at: datetime
    known_at: datetime
    tolerance: Decimal
    max_release_gap: timedelta
    rights: str = "synthetic_only"

    def __post_init__(self):
        if not isinstance(self.left,Indicator) or not isinstance(self.right,Indicator):
            raise ValueError("typed indicators required")
        a,b=self.left,self.right
        if (a.source==b.source or (a.frequency,a.unit,a.basis,a.currency)!=
                (b.frequency,b.unit,b.basis,b.currency)):
            raise ValueError("incompatible source or measurement context")
        if (not isinstance(self.evidence,str) or not self.evidence.strip()
                or len(self.evidence)>512 or self.rights!="synthetic_only"
                or _utc(self.known_at)<_utc(self.public_at)
                or _number(self.tolerance)<0
                or not isinstance(self.max_release_gap,timedelta)
                or not timedelta(0)<=self.max_release_gap<=timedelta(days=366)):
            raise ValueError("invalid reviewed fixture rule")


@dataclass(frozen=True)
class Discrepancy:
    status: str
    left: Vintage | None
    right: Vintage | None
    absolute_difference: Fraction | None
    tolerance: Fraction | None
    rule: ComparisonRule | None

    @property
    def production_eligible(self):
        return False


def compare(book, rule, economy, period, *, as_of_public, as_of_known):
    """Compare selected release values only with explicit reviewed equivalence.

    Scale is a decimal exponent. Fraction arithmetic is exact. Tolerance is in
    the unscaled common unit. No FX conversion, inferred equivalence, source
    winner, silent replacement, or quarantine of production records.
    """
    p,k=_utc(as_of_public),_utc(as_of_known)
    if not isinstance(book,VintageBook) or not isinstance(rule,ComparisonRule):
        raise ValueError("typed book and rule required")
    pattern=r"[0-9]{4}" if rule.left.frequency=="annual" else r"[0-9]{4}-Q[1-4]"
    if (not isinstance(economy,str) or not economy.strip()
            or not isinstance(period,str) or not re.fullmatch(pattern,period)
            or int(period[:4])==0):
        raise ValueError("explicit economy and period required")
    q=4 if rule.left.frequency=="annual" else int(period[-1])
    m,d=((3,31),(6,30),(9,30),(12,31))[q-1]
    if date(int(period[:4]),m,d)>=min(p,k).date():
        raise ValueError("incomplete period")
    if _utc(rule.public_at)>p or _utc(rule.known_at)>k:
        return Discrepancy("rule_unavailable",None,None,None,None,None)
    a=book.select(rule.left,economy,period,as_of_public=p,as_of_known=k)
    b=book.select(rule.right,economy,period,as_of_public=p,as_of_known=k)
    tol=_number(rule.tolerance)
    def result(status,diff=None):
        return Discrepancy(status,a,b,diff,tol,rule)
    if a is None or b is None:
        return result("missing_release")
    if a.alias.kind!=b.alias.kind or a.alias.kind=="aggregate":
        return result("geography_incompatible")
    if a.value is None or b.value is None:
        return result("not_reported")
    if abs(_utc(a.public_at)-_utc(b.public_at))>rule.max_release_gap:
        return result("release_gap_requires_review")
    av=_number(a.value)*Fraction(10)**rule.left.scale
    bv=_number(b.value)*Fraction(10)**rule.right.scale
    difference=abs(av-bv)
    return result("within_tolerance" if difference<=tol else "discrepancy_requires_review",difference)
