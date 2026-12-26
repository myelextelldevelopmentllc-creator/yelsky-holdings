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
    annual_amounts: dict[str, dict[str, tuple[int | None, int | None]]]
    # Accession -> (filed, most recent annual column, presentation).
    editions: dict[str, tuple[str, int, int]]

    def available(self, period, as_of):
        # Never select one possible value by comparing it with an annual
        # column that has not yet been released. The first re-presented
        # comparatives have earlier original statements of their own.
        return not any(
            basis and period == f"{latest}-12-31" and as_of and as_of <= filed
            for filed, latest, basis in self.editions.values()
        )

    def basis(self, year, line, as_of=None):
        """0 for original, 1 for continuing or None for unsupported."""
        period = year["period_end"]
        receipt = year["evidence"][line]
        published = receipt["filed"]
        if not self.available(period, as_of):
            return None
        column = self.editions.get(receipt["accession"])
        if column:
            filed, latest, _ = column
            if (published != filed or period not in {f"{latest-i}-12-31" for i in range(3)}
                    or receipt.get("form", "10-K") != "10-K"):
                return None
        elif period not in self.annual_amounts:
            return int(period > max(self.annual_amounts))
        # A later filing may repeat a consolidated figure in a note.
        # Only the identified statement and its actual column control.
        amount = year["values"][line]
        for basis, millions in enumerate(self.annual_amounts[period][line]):
            if millions is None or amount != millions * 1_000_000:
                continue
            if basis and published < self.filed:
                return None
            if column and basis != column[2]:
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
            "2020-12-31": {"net_income": (5449, 5449), "revenue": (32184, None), "operating_income": (7161, None)},
            "2021-12-31": {"net_income": (5921, 5921), "revenue": (35355, None), "operating_income": (7369, None)},
            "2022-12-31": {"net_income": (5777, 5777), "revenue": (34229, 26161), "operating_income": (6539, 4369)},
            "2023-12-31": {"net_income": (-6995, -6995), "revenue": (32681, 24610), "operating_income": (-9128, -10689)},
            "2024-12-31": {"net_income": (4173, 4173), "revenue": (None, 24575), "operating_income": (None, 4822)},
            "2025-12-31": {"net_income": (3250, 3250), "revenue": (None, 24948), "operating_income": (None, 4629)},
        },
        {
            "0000066740-23-000014": ("2023-02-08", 2022, 0),
            "0000066740-24-000016": ("2024-02-07", 2023, 0),
            "0000066740-25-000006": ("2025-02-05", 2024, 1),
            "0000066740-26-000014": ("2026-02-03", 2025, 1),
        },
    ),),
}


def reviewed_statement_matches(cik, year, keys, start, as_of=None):
    """Check the actual period and values even before a later scope change.

    No early disclosure of a later filing. The known source can already
    disprove a misdated receipt, a shifted fiscal year or a wrong amount.
    """
    for change in CHANGES.get(cik, ()):
        for line in keys:
            if line not in ("revenue", "operating_income", "net_income"):
                continue
            if not change.available(year["period_end"], as_of):
                return False
            receipt = year["evidence"][line]
            column = change.editions.get(receipt["accession"])
            if not column:
                continue
            filed, end_year, _ = column
            period = year["period_end"]
            if (receipt["filed"] != filed or receipt.get("form", "10-K") != "10-K"
                    or period not in {f"{end_year-i}-12-31" for i in range(3)}
                    or (start and start.isoformat() != period[:4]+"-01-01")):
                return False
            if line in year.get("values", {}):
                millions = change.annual_amounts[period][line][column[2]]
                if millions is None or year["values"][line] != millions * 1_000_000:
                    return False
    return True


def presentation_exclusions(cik, years, as_of=None):
    """Map blocked factors to the first point of disagreement in their window.

    Use the two operands' amounts and filing vintages, even if the current report is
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
                    basis = change.basis(new, line, as_of)
                    if basis is not None and basis == change.basis(old, line, as_of):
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
