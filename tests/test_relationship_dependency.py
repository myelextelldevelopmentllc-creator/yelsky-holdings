import unittest
from dataclasses import replace
from decimal import Decimal

from research.relationship_dependency import Dependency, concentration


class DependencyTests(unittest.TestCase):
    def setUp(self):
        self.a = Dependency("issuer", "buyer", "revenue", "2025-01-01", "2025-12-31",
                            "USD", "consolidated", "net sales", "13", "100", "e1", "d1")

    def test_unknown_and_exact_decimal(self):
        self.assertEqual(self.a.share(), Decimal("0.13"))
        self.assertIsNone(replace(self.a, numerator=None).share())
        self.assertIsNone(replace(self.a, denominator=None).share())
        self.assertIsNone(replace(self.a, numerator="0", denominator="0").share())
        for value in ("NaN", "-1", "101", 13.0):
            with self.assertRaises(ValueError):
                replace(self.a, numerator=value)

    def test_concentration_requires_disjoint_basis(self):
        b = replace(self.a, counterparty="buyer2", numerator="20", evidence_id="e2")
        c = replace(self.a, counterparty="buyer3", numerator=None, evidence_id="e3")
        self.assertIsNone(concentration([self.a, b])["observed_share"])
        with self.assertRaises(ValueError):
            concentration([self.a, b], nonoverlap_review_reference=" ")
        out = concentration([self.a, self.a, b, c], nonoverlap_review_reference="synthetic review")
        self.assertEqual(out, dict(observed_share=Decimal("0.33"), known_counterparties=2, unknown_counterparties=1))
        for other in (replace(b, metric="procurement"), replace(b, currency="EUR"),
                      replace(b, period_end="2025-11-30"), replace(b, denominator_evidence_id="other")):
            with self.assertRaisesRegex(ValueError, "incompatible_denominators"):
                concentration([self.a, other], nonoverlap_review_reference="review")
        with self.assertRaisesRegex(ValueError, "conflicting_or_overlapping_counterparty"):
            concentration([self.a, replace(self.a, numerator="14")])
        with self.assertRaisesRegex(ValueError, "aggregate_exceeds_denominator"):
            concentration([self.a, replace(b, numerator="90")], nonoverlap_review_reference="review")
