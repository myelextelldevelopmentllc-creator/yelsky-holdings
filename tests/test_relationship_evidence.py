"""Synthetic acceptance tests only; no claims about real issuers."""
from dataclasses import replace
import unittest

from research.relationship_evidence import (
    Evidence, Review, from_disclosed_edge, snapshot, observed_coverage, evaluate_candidates,
    search_status, supply_reachability,
)

EARLY = "2025-01-01T00:00:00Z"
PUBLIC = "2025-02-01T00:00:00.100Z"
KNOWN = "2025-02-02T00:00:00Z"
REVIEWED = "2025-03-01T00:00:00Z"
LATE = "2025-04-01T00:00:00Z"
END = "2026-01-01T00:00:00Z"


class EvidenceTests(unittest.TestCase):
    def setUp(self):
        self.e = Evidence("e", "supplier", "buyer", "supplies",
                          "https://example.invalid/filing", "Synthetic",
                          PUBLIC, KNOWN, EARLY, END)
        self.r = Review("r", "e", REVIEWED, "confirmed", "Reviewer", "Checked")
        self.key = self.e.key

    def snap(self, records=None, reviews=None, **kw):
        args = dict(public_cutoff=LATE, knowledge_cutoff=LATE, effective_at=LATE)
        args.update(kw)
        return snapshot([self.e] if records is None else records,
                        [self.r] if reviews is None else reviews, **args)

    def test_separate_public_knowledge_review_and_fractional_cutoffs(self):
        self.assertEqual(self.snap(public_cutoff="2025-02-01T00:00:00Z"), {})
        self.assertEqual(self.snap(knowledge_cutoff=PUBLIC), {})
        self.assertEqual(self.snap(knowledge_cutoff=KNOWN)[self.key]["evidence"][0]["decision"], "pending")
        self.assertEqual(self.snap(knowledge_cutoff=REVIEWED)[self.key]["status"], "confirmed")
        self.assertEqual(self.snap(public_cutoff=PUBLIC)[self.key]["status"], "confirmed")

    def test_half_open_interval_and_unknown_bounds(self):
        self.assertEqual(self.snap(effective_at=END)[self.key]["status"], "not_established")
        self.assertEqual(self.snap(effective_at=EARLY)[self.key]["status"], "confirmed")
        unknown = replace(self.e, effective_from=None)
        view = self.snap([unknown])[self.key]
        self.assertEqual(view["status"], "not_established")
        self.assertEqual(view["evidence"][0]["timing"], "unknown_interval")

    def test_revocation_preserves_prior_snapshot_and_other_evidence(self):
        revoke = Review("v", "e", LATE, "revoked", "Reviewer", "Withdraw")
        self.assertEqual(self.snap(reviews=[revoke, self.r], knowledge_cutoff=REVIEWED)[self.key]["status"], "confirmed")
        self.assertEqual(self.snap(reviews=[revoke, self.r])[self.key]["status"], "not_established")
        second = replace(self.e, evidence_id="e2")
        review2 = replace(self.r, event_id="r2", evidence_id="e2")
        self.assertEqual(self.snap([second, self.e], [revoke, self.r, review2])[self.key]["status"], "confirmed")

    def test_rejection_not_contradiction_and_conflicting_reviewed_disclosures(self):
        contrary = replace(self.e, evidence_id="c", polarity="contradicts")
        reject = replace(self.r, event_id="c1", evidence_id="c", decision="rejected")
        self.assertEqual(self.snap([self.e, contrary], [self.r, reject])[self.key]["status"], "confirmed")
        confirm = replace(reject, decision="confirmed")
        self.assertEqual(self.snap([self.e, contrary], [self.r, confirm])[self.key]["status"], "conflicting")
        self.assertEqual(self.snap([contrary], [confirm])[self.key]["status"], "contradicted")

    def test_duplicate_ids_and_direction(self):
        self.assertEqual(len(self.snap([self.e, self.e], [self.r, self.r])[self.key]["evidence"]), 1)
        with self.assertRaisesRegex(ValueError, "conflicting_immutable_id"):
            self.snap([self.e, replace(self.e, label="Changed")])
        reversed_edge = replace(self.e, evidence_id="rev", source="buyer", target="supplier")
        self.assertNotEqual(reversed_edge.key, self.key)
        competitor = replace(self.e, kind="competes_with")
        self.assertEqual(competitor.key, replace(competitor, source="buyer", target="supplier").key)

    def test_invalid_review_events(self):
        with self.assertRaisesRegex(ValueError, "review_without_prior_evidence"):
            self.snap(reviews=[replace(self.r, known_at=PUBLIC)])
        with self.assertRaisesRegex(ValueError, "ambiguous_review_order"):
            self.snap(reviews=[self.r, replace(self.r, event_id="same", decision="rejected")])
        with self.assertRaisesRegex(ValueError, "revocation_requires_confirmation"):
            self.snap(reviews=[replace(self.r, decision="revoked")])

    def test_explicit_legacy_adapter(self):
        row = dict(edge_id="old", source_node="supplier", target_node="buyer",
                   kind="supplies", evidence_url=self.e.url, evidence_label="Synthetic",
                   valid_from=EARLY, valid_until=END, reviewed_at=REVIEWED,
                   reviewer="Analyst", review_note="Checked", weight=1)
        item, review = from_disclosed_edge(row, public_at=PUBLIC, local_receipt_at=KNOWN,
                                               local_review_receipt_at=LATE)
        self.assertEqual(self.snap([item], [review])[self.key]["status"], "confirmed")
        self.assertEqual(self.snap([item], [review], knowledge_cutoff=REVIEWED)[self.key]["evidence"][0]["decision"], "pending")
        with self.assertRaises(ValueError):
            from_disclosed_edge(dict(row, reviewed_at=None), public_at=PUBLIC, local_receipt_at=KNOWN,
                                local_review_receipt_at=LATE)

    def test_coverage_has_no_invented_denominator(self):
        extra = replace(self.e, evidence_id="e2")
        event = replace(self.r, event_id="r2", evidence_id="e2")
        graph = self.snap([self.e, extra], [self.r, event])
        stats = observed_coverage(graph, company="supplier", selected_documents=["a", "b"], reviewed_documents=["a"])
        self.assertEqual(stats["observed_typed_edges"], 1)
        self.assertEqual(stats["document_coverage"], .5)
        self.assertIsNone(stats["expected_edges"])
        self.assertIsNone(observed_coverage({}, company="unknown", selected_documents=[], reviewed_documents=[])["document_coverage"])
        with self.assertRaises(ValueError):
            observed_coverage({}, company="supplier", selected_documents=["a"], reviewed_documents=["b"])

    def test_benchmark_counts_wrong_direction_and_abstention(self):
        rows = [
            dict(issuer="A", passage_id="1", split="dev", expected=[self.key], predicted=[self.key]),
            dict(issuer="B", passage_id="2", split="heldout", expected=[self.key], predicted=[("buyer", "supplier", "supplies")]),
            dict(issuer="B", passage_id="3", split="heldout", expected=[self.key], predicted=None),
            dict(issuer="C", passage_id="4", split="heldout", expected=[], predicted=[]),
        ]
        result = evaluate_candidates(rows)["heldout"]
        self.assertEqual((result["tp"], result["fp"], result["fn"]), (0, 1, 2))
        self.assertEqual(result["abstention"], 1/3)
        self.assertEqual(result["coverage"], 2/3)
        with self.assertRaisesRegex(ValueError, "issuer_split_leakage"):
            evaluate_candidates(rows + [dict(rows[0], passage_id="5", split="heldout")])


    def test_search_states_distinguish_absence_from_rejection(self):
        args = dict(selected_documents=["a"], reviewed_documents=["a"],
                    complete_review_attested=True)
        self.assertEqual(search_status(**args, candidate_states=[]), "no_relationship_disclosed")
        self.assertEqual(search_status(**args, candidate_states=["rejected"]), "reviewed_candidates_not_confirmed")
        self.assertEqual(search_status(**args, candidate_states=["pending"]), "pending")
        self.assertEqual(search_status(**args, candidate_states=["confirmed"]), "confirmed")
        self.assertEqual(search_status(selected_documents=["a"], reviewed_documents=[], candidate_states=[]), "unsearched")
        self.assertEqual(search_status(selected_documents=["a", "b"], reviewed_documents=["a"], candidate_states=[]), "searched_partial")

    def test_bounded_supply_paths_cycle_and_deduplication(self):
        graph = {(a, b, kind): {"status": status} for a, b, kind, status in [
            ("A", "B", "supplies", "confirmed"), ("A", "B", "manufactures_for", "confirmed"),
            ("B", "C", "supplies", "confirmed"), ("A", "D", "supplies", "confirmed"),
            ("D", "C", "supplies", "confirmed"), ("C", "A", "supplies", "confirmed"),
            ("C", "E", "owns", "confirmed"), ("C", "F", "supplies", "conflicting"),
        ]}
        view = supply_reachability(graph, focal="A", direction="downstream")
        self.assertEqual(view["entities"], ["B", "C", "D"])
        self.assertEqual(len(view["paths"]), 4)
        self.assertEqual(len(view["cycles"]), 2)
        self.assertIsNone(view["aggregate_exposure"])
        self.assertEqual(supply_reachability(graph, focal="C", max_depth=1)["entities"], ["B", "D"])
        self.assertTrue(supply_reachability(graph, focal="A", direction="downstream", max_steps=1)["truncated"])
