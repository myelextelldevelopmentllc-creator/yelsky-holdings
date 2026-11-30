import unittest
from copy import deepcopy
from research.relationship_benchmark import validate_manifest,evaluate_manifest


class BenchmarkTests(unittest.TestCase):
    def row(self,i,issuer,split,status="adjudicated"):
        return dict(passage_id=str(i),issuer=issuer,split=split,url="https://example.invalid/"+str(i),
            locator="Item 1, paragraph 1",public_at="2025-01-01T00:00:00Z",rights_reference="synthetic",
            category="ambiguous" if status=="ambiguous" else "supplier",label_status=status,
            expected=None if status!="adjudicated" else [["a","b","supplies"]],
            reviewer=None if status=="pending" else "Reviewer 1",
            second_reviewer=None if status=="pending" else "Reviewer 2",
            adjudication_note=None if status=="pending" else "Synthetic fixture")

    def test_ambiguous_separate_and_frozen_manifest(self):
        rows=[self.row(1,"A","dev"),self.row(2,"B","heldout"),self.row(3,"C","heldout","ambiguous")]
        fingerprint=validate_manifest(rows)
        result=evaluate_manifest(rows,{"1":[["a","b","supplies"]],"2":None,"3":None},frozen_sha256=fingerprint)
        self.assertEqual(result["metrics"]["heldout"]["recall"],0)
        self.assertEqual(result["ambiguous"]["heldout"],{"passages":1,"abstained":1})
        self.assertIsNone(result["heldout_point_estimate_meets_target"])
        self.assertFalse(result["production_certified"])
        rows[0]["locator"]="changed"
        with self.assertRaisesRegex(ValueError,"digest_mismatch"):
            evaluate_manifest(rows,{"1":None,"2":None,"3":None},frozen_sha256=fingerprint)

    def test_pending_and_issuer_leakage(self):
        rows=[self.row(1,"A","dev","pending"),self.row(2,"B","heldout")]
        with self.assertRaisesRegex(ValueError,"pending_labels"):
            evaluate_manifest(rows,{"1":None,"2":None},frozen_sha256=validate_manifest(rows))
        rows[1]["issuer"]="A"
        with self.assertRaisesRegex(ValueError,"issuer_split_leakage"):
            validate_manifest(rows)


    def test_precision_uncertainty_does_not_certify_small_sample(self):
        from research.relationship_benchmark import wilson_interval
        self.assertIsNone(wilson_interval(0,0))
        self.assertLess(wilson_interval(1,1)[0],0.95)
        self.assertGreater(wilson_interval(100,100)[0],0.95)
        rows=[self.row(1,"A","dev"),self.row(2,"B","heldout")]
        result=evaluate_manifest(rows,{"1":[["a","b","supplies"]],"2":[["a","b","supplies"]]},
                                 frozen_sha256=validate_manifest(rows))
        self.assertTrue(result["heldout_point_estimate_meets_target"])
        self.assertFalse(result["heldout_precision_lower_bound_meets_target"])
        self.assertFalse(result["production_certified"])


    def test_extraction_run_binds_manifest_metadata(self):
        from research.relationship_benchmark import evaluate_extraction_run
        from research.relationship_candidate_extraction import RULE_VERSION
        rows=[self.row(1,"A","dev"),self.row(2,"B","heldout")]
        results=[dict(passage_id=r["passage_id"],issuer=r["issuer"],source_url=r["url"],
                      source_locator=r["locator"],rights_reference=r["rights_reference"],
                      public_at=r["public_at"],rule_version=RULE_VERSION,status="abstained",
                      candidates=[]) for r in rows]
        frozen=validate_manifest(rows)
        a=evaluate_extraction_run(rows,results,frozen_sha256=frozen)
        b=evaluate_extraction_run(rows,list(reversed(results)),frozen_sha256=frozen)
        self.assertEqual(a["extraction_run_sha256"],b["extraction_run_sha256"])
        results[0]["source_locator"]="wrong"
        with self.assertRaisesRegex(ValueError,"extraction_manifest_mismatch"):
            evaluate_extraction_run(rows,results,frozen_sha256=frozen)
