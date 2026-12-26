"""Dated, issuer-specific exclusions for changes in statement presentation.

Evidence in docs/ANNUAL_SCOPE_TRANSITIONS.md. This policy only removes
comparisons. It never edits a reported amount or grants eligibility.
"""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class PresentationChange:
    filed: str
    accession: str
    # USD millions in the original and continuing columns, respectively.
    annual_amounts: dict[str, dict[str, tuple[int, int]]]
    original: frozenset[str]
    continuing: frozenset[str]

    def basis(self, year, line):
        receipt = year["evidence"][line]
        period = year["period_end"]
        accession = receipt["accession"]
        filed = receipt["filed"]
        if period not in self.annual_amounts:
            return int(period > max(self.annual_amounts))
        # The same original number can reappear in a later breakdown.
        # A new accession or filing date alone does not prove the scope.
        amount = year["values"][line]
        for basis, millions in enumerate(self.annual_amounts[period][line]):
            if amount != millions * 1_000_000:
                continue
            if basis and (filed < self.filed or accession in self.original):
                return None
            if not basis and accession in self.continuing:
                return None
            return basis
        return None


# 3M presented the Solventum business in discontinued operations in its
# FY2024 annual statement, including two comparative columns. The first
# changed *annual presentation*, not the separation date, is the boundary.
CHANGES = {
    "0000066740": (PresentationChange(
        "2025-02-05", "0000066740-25-000006",
        {
            "2022-12-31": {"revenue": (34229, 26161), "operating_income": (6539, 4369)},
            "2023-12-31": {"revenue": (32681, 24610), "operating_income": (-9128, -10689)},
        },
        frozenset({"0000066740-23-000014", "0000066740-24-000016"}),
        frozenset({"0000066740-25-000006", "0000066740-26-000014"}),
    ),),
}


def presentation_exclusions(cik, years, as_of=None):
    """Map blocked factors to the first point of disagreement in their window.

    Use the two operands' filing vintages, even if the current report is
    much later. Two pre-change receipts can still be compared. Missing,
    misbound or malformed evidence is handled by the ordinary fiscal checks.
    """
    rules = CHANGES.get(cik, ())
    result = {}
    for change in rules:
        if as_of is not None and change.filed >= as_of:
            continue
        for offset, (new, old) in enumerate(zip(years[:5], years[1:6])):
            periods = (new.get("period_end"), old.get("period_end"))
            if not any(end in change.annual_amounts for end in periods):
                continue
            for line in ("revenue", "operating_income"):
                try:
                    pair = (new["evidence"][line], old["evidence"][line])
                    accessions = [item["accession"] for item in pair]
                    basis = change.basis(new, line)
                    if basis is not None and basis == change.basis(old, line):
                        continue
                except (KeyError, TypeError):
                    continue
                affected = []
                if line == "revenue":
                    if offset == 0:
                        affected.extend(("revenue_growth", "revenue_growth_1y"))
                    for n in (3, 5):
                        if offset < n and len(years) > n:
                            affected.append(f"revenue_cagr_{n}y")
                    if len(years) >= 4:
                        affected.append("revenue_growth_consistency")
                elif offset == 0:
                    affected.append("operating_income_growth")
                if offset == 0:
                    affected.append("operating_margin_change")
                if offset < 4 and len(years) >= 3:
                    affected.append("operating_margin_stability")
                for factor in affected:
                    result.setdefault(factor, {
                        "reason": "changed_statement_scope", "line": line,
                        "periods": list(periods), "accessions": accessions,
                        "source": change.accession, "filed": change.filed,
                    })
    return result
