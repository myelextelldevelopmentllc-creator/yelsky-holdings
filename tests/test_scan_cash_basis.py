"""Carry point-in-time cash receipts into the browser's fresh weight scenarios."""
from copy import deepcopy
import unittest

from research.report import _sec_scan_cash_basis
import test_annual_comparison_boundaries as annual


class CashBasis(unittest.TestCase):
    def setUp(self):
        case = annual.AnnualComparisons()
        case.setUp()
        self.addCleanup(case.doCleanups)
        self.case = case
        self.row, self.history, _ = case.publish()

    def verify(self, expected, as_of=annual.AS_OF):
        original = deepcopy(self.history)
        proof = _sec_scan_cash_basis(annual.CIK, self.history, as_of)
        self.assertEqual(proof["cik"], annual.CIK)
        self.assertEqual(proof["count"], min(5, len(self.history)))
        self.assertEqual(self.history, original)
        self.assertEqual(len(proof["periods"]), expected)
        return proof

    def test_new_build_matches_history_and_caps_the_defined_window(self):
        self.assertEqual(self.row["selection"]["values"]["fcf_consistency"], 1)
        self.assertEqual(self.row["cash_basis"], self.verify(5))
        for item, year in zip(self.row["cash_basis"]["periods"], self.history[:5], strict=True):
            for metric, key in [("operating_cash", "cash"), ("capex", "payment")]:
                self.assertEqual(item[key], year["values"][metric])
                self.assertEqual(item["start"], year["period_starts"][metric])
                self.assertEqual(item["accession"], year["evidence"][metric]["accession"])
                self.assertEqual(item["filed"], year["evidence"][metric]["filed"])
                self.assertEqual(item["end"], year["period_end"])

    def test_filing_exclusive_and_no_splicing_across_gaps(self):
        self.verify(0, "2026-02-10")
        self.verify(5, "2026-02-11")
        self.history.pop(3)
        self.verify(3)

    def test_no_partial_or_mixed_vintage_silently_shortens_denominator(self):
        old = deepcopy(self.history)
        for field, value in (("cik", "999"), ("unit", "EUR"), ("accession", "0000002000-24-000002"),
                             ("filed", "2024-02-11"), ("form", "10-Q"), ("tag", "Assets")):
            self.history = deepcopy(old)
            self.history[2]["evidence"]["capex"][field] = value
            self.verify(2)
        for payment in (-2, None, True, "12", 2**53, float("inf")):
            self.history = deepcopy(old)
            self.history[2]["values"]["capex"] = payment
            self.verify(2)

    def test_zero_is_observed_and_negative_fcf_is_allowed(self):
        self.history = self.history[:3]
        self.history[1]["values"].update(capex=0, operating_cash=0, free_cash_flow=0)
        self.history[2]["values"].update(capex=7, operating_cash=-3, free_cash_flow=-10)
        self.assertEqual([r["cash"]-r["payment"] for r in self.verify(3)["periods"]], [50, 0, -10])
