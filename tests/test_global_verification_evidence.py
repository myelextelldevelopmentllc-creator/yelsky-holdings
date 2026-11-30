from dataclasses import replace
import unittest
from research.global_verification_evidence import (
    GROUPS,REVIEW_AREAS,CheckEvidence,ReviewEvidence,Handoff,assess,
)

BASE="a"*40
HEAD="b"*40
CHECKOUT="c"*40
REGISTRY={"YEL-MACRO-036"}


class GlobalVerificationTests(unittest.TestCase):
    def setUp(self):
        checks=tuple(CheckEvidence(g,"passed",HEAD,BASE,CHECKOUT,1,2) for g in sorted(GROUPS))
        reviews=tuple(ReviewEvidence(a,"verifier","passed",HEAD,BASE,3) for a in sorted(REVIEW_AREAS))
        self.h=Handoff(1,"developer",BASE,HEAD,CHECKOUT,tuple(REGISTRY),checks,reviews,())
        self.args=dict(current_base=BASE,current_head=HEAD,verified_checkout=CHECKOUT,
                       registered_features=REGISTRY)

    def assess(self,h=None,**kw):
        return assess(self.h if h is None else h,**(self.args|kw))

    def test_complete_declarations_are_not_authority(self):
        r=self.assess()
        self.assertEqual(r["status"],"evidence_complete_unverified")
        self.assertFalse(r["merge_authorized"])
        self.assertFalse(r["production_authorized"])

    def test_stale_refs_and_checkout(self):
        for key,problem in (("current_base","stale_base"),("current_head","stale_head"),
                            ("verified_checkout","checkout_mismatch")):
            self.assertIn(problem,self.assess(**{key:"d"*40})["problems"])

    def test_failed_skipped_duplicate_and_missing_checks(self):
        c=self.h.checks[0]
        for result in ("failed","pending","skipped"):
            h=replace(self.h,checks=(replace(c,result=result),)+self.h.checks[1:])
            self.assertIn("failed_or_stale_check:"+c.group,self.assess(h)["problems"])
        for checks in (self.h.checks[1:],self.h.checks+(c,)):
            self.assertIn("missing_or_ambiguous_check:"+c.group,
                          self.assess(replace(self.h,checks=checks))["problems"])

    def test_stale_checkout_and_review(self):
        c=self.h.checks[0]
        r=self.h.reviews[0]
        h=replace(self.h,checks=(replace(c,checkout=HEAD),)+self.h.checks[1:],
                  reviews=(replace(r,head=BASE),)+self.h.reviews[1:])
        self.assertEqual(len(self.assess(h)["problems"]),2)

    def test_no_self_review(self):
        r=self.h.reviews[0]
        h=replace(self.h,reviews=(replace(r,reviewer="DEVELOPER"),)+self.h.reviews[1:])
        self.assertIn("failed_stale_or_self_review:"+r.area,self.assess(h)["problems"])

    def test_missing_reviews_and_dependency_blockers(self):
        h=replace(self.h,reviews=(),blockers=("accounting dependency",),production_requested=True)
        result=self.assess(h)
        self.assertEqual(result["status"],"blocked")
        self.assertIn("declared_blockers",result["problems"])
        self.assertIn("production_out_of_scope",result["problems"])
        self.assertEqual(sum(p.startswith("missing_or_ambiguous_review:") for p in result["problems"]),3)

    def test_registry_scope_and_invalid_input(self):
        self.assertIn("unregistered_feature",self.assess(registered_features=set())["problems"])
        with self.assertRaises(ValueError):
            replace(self.h,feature_ids=("NEW-ID",))
        with self.assertRaises(ValueError):
            replace(self.h,base="abcdef")
        with self.assertRaises(ValueError):
            replace(self.h,checks=list(self.h.checks))
        with self.assertRaises(ValueError):
            replace(self.h,pr=True)
