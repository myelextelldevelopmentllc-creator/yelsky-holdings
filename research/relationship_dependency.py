"""Conservative period-specific exposure calculations, offline only.

No accounting normalization, FX conversion, inference, or graph-weight use.
Inputs are independently reviewed, compatible financial disclosures.
"""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal, InvalidOperation, localcontext
from .relationship_evidence import required


def _amount(value):
    if value is None:
        return None
    if type(value) not in (str, int, Decimal):
        raise ValueError("exact_decimal_required")
    try:
        result = Decimal(value)
    except (InvalidOperation, ValueError):
        raise ValueError("invalid_amount") from None
    if not result.is_finite() or result < 0:
        raise ValueError("invalid_amount")
    return result


@dataclass(frozen=True)
class Dependency:
    reporting_entity: str
    counterparty: str
    metric: str
    period_start: str
    period_end: str
    currency: str
    scope: str
    denominator_basis: str
    numerator: str | int | Decimal | None
    denominator: str | int | Decimal | None
    evidence_id: str
    denominator_evidence_id: str

    def __post_init__(self):
        required(self.reporting_entity, self.counterparty, self.currency, self.scope,
                 self.denominator_basis, self.evidence_id, self.denominator_evidence_id)
        if self.reporting_entity == self.counterparty or self.metric not in ("revenue", "procurement"):
            raise ValueError("invalid_dependency")
        if date.fromisoformat(self.period_start) > date.fromisoformat(self.period_end):
            raise ValueError("invalid_period")
        if len(self.currency) != 3 or not self.currency.isascii() or not self.currency.isalpha() or self.currency != self.currency.upper():
            raise ValueError("invalid_currency")
        numerator, denominator = _amount(self.numerator), _amount(self.denominator)
        if numerator is not None and denominator is not None and numerator > denominator:
            raise ValueError("numerator_exceeds_denominator")

    @property
    def basis(self):
        return (self.reporting_entity, self.metric, self.period_start, self.period_end,
                self.currency, self.scope, self.denominator_basis, _amount(self.denominator),
                self.denominator_evidence_id)

    def share(self):
        n, d = _amount(self.numerator), _amount(self.denominator)
        if n is None or d is None or d == 0:
            return None
        with localcontext() as context:
            context.prec = 34
            return n / d


def concentration(rows, *, nonoverlap_review_reference=None):
    """Aggregate known same-basis amounts only with explicit nonoverlap review.

    The returned share describes the supplied counterparties, not complete
    company coverage or a supply-network propagation estimate.
    """
    rows = list(rows)
    if not rows:
        return {"observed_share": None, "known_counterparties": 0, "unknown_counterparties": 0}
    by_party = {}
    for row in rows:
        if row.basis != rows[0].basis:
            raise ValueError("incompatible_denominators")
        if row.counterparty in by_party and by_party[row.counterparty] != row:
            raise ValueError("conflicting_or_overlapping_counterparty")
        by_party[row.counterparty] = row
    values = list(by_party.values())
    known = [r for r in values if r.share() is not None]
    result = {"observed_share": None, "known_counterparties": len(known),
              "unknown_counterparties": len(values) - len(known)}
    if nonoverlap_review_reference is not None:
        required(nonoverlap_review_reference)
    if not known or nonoverlap_review_reference is None:
        return result
    denominator = _amount(known[0].denominator)
    with localcontext() as context:
        context.prec = 34
        total = sum((_amount(row.numerator) for row in known), Decimal(0))
        if total > denominator:
            raise ValueError("aggregate_exceeds_denominator")
        result["observed_share"] = total / denominator
    return result
