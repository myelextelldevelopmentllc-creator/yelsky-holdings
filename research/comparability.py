"""Dated, issuer-specific exclusions for changes in statement presentation.

Evidence in docs/ANNUAL_SCOPE_TRANSITIONS.md and docs/DISCLOSED_BASES.md. This policy only removes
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


# FY2021 was the first reviewed annual edition showing 3M's revised
# pension basis. Do not use its comparative figures at an earlier cutoff.
_PENSION_RELEASE = "2022-02-09"
_PENSION_10K = "0000066740-22-000010"
_PENSION_COLUMNS = {
    "0001558370-20-000581": ("2020-02-06", 0, {2019}),
    "0001558370-21-000737": ("2021-02-04", 0, {2019, 2020}),
    _PENSION_10K: (_PENSION_RELEASE, 1, {2019, 2020, 2021}),
    "0000066740-23-000014": ("2023-02-08", 1, {2020, 2021}),
    "0000066740-24-000016": ("2024-02-07", 1, {2021}),
}
_PENSION_LINES = {
    "net_income": {2019: (4570, 4517), 2020: (5384, 5449), 2021: (None, 5921)},
    "pretax_income": {2019: (5712, 5643), 2020: (6711, 6795), 2021: (None, 7204)},
    "tax_expense": {2019: (1130, 1114), 2020: (1318, 1337), 2021: (None, 1285)},
}


def _pension_column(year, line, as_of):
    period = year.get("period_end")
    evidence, values = year.get("evidence"), year.get("values")
    if not isinstance(evidence, dict) or not isinstance(values, dict):
        return None
    proof = evidence.get(line)
    if (not isinstance(proof, dict) or not isinstance(period, str) or not period[:4].isascii()
            or not period[:4].isdigit() or not isinstance(proof.get("accession"), str)):
        return None
    column = _PENSION_COLUMNS.get(proof["accession"])
    if not column:
        return None
    filed, basis, spans = column
    y = int(period[:4])
    if (period != f"{y}-12-31" or y not in spans or proof.get("filed") != filed
            or proof.get("form", "10-K") != "10-K" or (as_of and filed >= as_of)
            or proof.get("start", f"{y}-01-01") != f"{y}-01-01" or proof.get("end", period) != period
            or proof.get("taxonomy", "us-gaap") != "us-gaap" or proof.get("unit", "USD") != "USD"
            or proof.get("currency", "USD") != "USD"):
        return None
    value = _PENSION_LINES[line][y][basis]
    if value is None or values.get(line) != value * 1_000_000:
        return None
    return basis


def _pension_change(years, as_of):
    if len(years) < 2 or not as_of or as_of <= _PENSION_RELEASE:
        return {}
    newer, older = years[:2]
    periods = [y.get("period_end") for y in (newer, older)]
    if periods not in (["2021-12-31", "2020-12-31"], ["2020-12-31", "2019-12-31"]):
        return {}
    if not all(isinstance(y.get("evidence"), dict) for y in (newer, older)):
        return {}
    receipts = [y["evidence"].get("net_income") for y in (newer, older)]
    if not all(isinstance(r, dict) and isinstance(r.get("accession"), str)
               and isinstance(r.get("filed"), str) and r["filed"] < as_of for r in receipts):
        return {}
    current, prior = (_pension_column(y, "net_income", as_of) for y in (newer, older))
    if current is not None and current == prior:
        return {}
    boundary = {
        "reason": "changed_statement_scope", "line": "net_income",
        "periods": periods, "accessions": [r["accession"] for r in receipts],
        "source": _PENSION_10K, "filed": _PENSION_RELEASE,
    }
    blocked = {"net_income_growth": boundary}
    if all("depreciation_amortization" in y["evidence"] for y in (newer, older)):
        blocked["ffo_growth"] = dict(boundary)
    return blocked


def reviewed_statement_matches(cik, year, keys, start, as_of=None):
    """Check the actual period and values even before a later scope change.

    No early disclosure of a later filing. The known source can already
    disprove a misdated receipt, a shifted fiscal year or a wrong amount.
    """
    for change in CHANGES.get(cik, ()):
        for line in keys:
            if (cik == "0000066740" and line in _PENSION_LINES
                    and year.get("period_end") in ("2019-12-31", "2020-12-31", "2021-12-31")):
                evidence = year.get("evidence")
                receipt = evidence.get(line) if isinstance(evidence, dict) else None
                if not isinstance(receipt, dict) or not isinstance(receipt.get("accession"), str):
                    return False
                if receipt["accession"] in _PENSION_COLUMNS and (
                        _pension_column(year, line, as_of) is None
                        or (start and start.isoformat() != year["period_end"][:4]+"-01-01")):
                    return False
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
    result = _pension_change(years, as_of) if cik == "0000066740" else {}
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
