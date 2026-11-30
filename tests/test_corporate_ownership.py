import unittest
from dataclasses import replace
from decimal import Decimal

from research.relationship_evidence import Evidence,Review
from research.corporate_ownership import OwnershipClaim,CorporateEvent,project,hierarchy,event_history

PUB="2025-02-01T00:00:00Z"
KNOWN="2025-02-02T00:00:00Z"
REV="2025-02-03T00:00:00Z"
START="2025-01-01T00:00:00Z"
END="2026-01-01T00:00:00Z"
LATE="2025-03-01T00:00:00Z"


class OwnershipTests(unittest.TestCase):
    def evidence(self,i,a="a",b="b",**kwargs):
        args=dict(evidence_id=i,source=a,target=b,kind="owns",url="https://example.invalid/filing",
                  label="Synthetic",public_at=PUB,known_at=KNOWN,effective_from=START,effective_until=END)
        args.update(kwargs)
        return Evidence(**args)

    def claim(self,i,a="a",b="b",scope="direct_control",**kwargs):
        return OwnershipClaim(self.evidence(i,a,b),scope,"identity-review","rights",**kwargs)

    def review(self,claim,decision="confirmed",known=REV,event_id=None):
        i=claim.evidence.evidence_id
        return Review(event_id or i+":r",claim.review_id,known,decision,"Reviewer","Synthetic")

    def graph(self,claims,reviews,**kwargs):
        args=dict(public_cutoff=LATE,knowledge_cutoff=LATE,effective_at=REV)
        args.update(kwargs)
        return project(claims,reviews,**args)

    def test_equity_voting_and_control_distinct(self):
        equity=self.claim("e",scope="direct_equity",basis="ordinary shares",percent="80")
        votes=self.claim("v",scope="direct_voting",basis="voting rights",percent="30")
        g=self.graph([equity,votes],[self.review(equity),self.review(votes)])
        self.assertEqual(g[equity.key]["percent"],Decimal("80"))
        self.assertEqual(g[votes.key]["percent"],Decimal("30"))
        self.assertEqual(hierarchy(g,focal="a")["entities"],[])
        with self.assertRaises(ValueError):
            self.claim("bad",scope="direct_control",percent="90")
        for value in ("NaN","101","-1",12.5,"0"):
            with self.assertRaises(ValueError):
                self.claim("bad",scope="direct_equity",basis="ordinary shares",percent=value)

    def test_point_listing_never_active(self):
        e=self.evidence("p",effective_from=None,effective_until=None)
        c=OwnershipClaim(e,"subsidiary_listing","identity","rights",as_of_date="2024-12-31")
        g=self.graph([c],[self.review(c)],observation_date="2024-12-31")
        self.assertEqual(g[c.key]["point_status"],"confirmed")
        self.assertEqual(g[c.key]["status"],"not_established")
        self.assertEqual(hierarchy(g,focal="a")["entities"],[])
        self.assertEqual(self.graph([c],[self.review(c)],observation_date="2025-01-01")[c.key]["point_status"],"not_established")
        with self.assertRaises(ValueError):
            self.claim("bad",scope="subsidiary_listing")

    def test_cutoffs_revocation_conflict(self):
        c=self.claim("c",scope="direct_equity",basis="all equity",percent="60")
        d=self.claim("d",scope="direct_equity",basis="all equity",percent="70")
        r=[self.review(c),self.review(d,known=LATE)]
        self.assertEqual(self.graph([c,d],r,knowledge_cutoff=REV)[c.key]["percent"],Decimal("60"))
        self.assertEqual(self.graph([c,d],r)[c.key]["status"],"conflicting")
        self.assertEqual(self.graph([c,d],r,public_cutoff=START),{})
        self.assertEqual(self.graph([c,d],r,knowledge_cutoff=KNOWN)[c.key]["status"],"not_established")
        r.append(self.review(d,"revoked",known="2025-04-01T00:00:00Z",event_id="d:revoked"))
        self.assertEqual(self.graph([c,d],r,knowledge_cutoff="2025-04-02T00:00:00Z")[c.key]["percent"],Decimal("60"))
        self.assertEqual(self.graph([c],r[:1],effective_at=END)[c.key]["status"],"not_established")
        with self.assertRaisesRegex(ValueError,"conflicting_typed_evidence_id"):
            self.graph([c,replace(c,percent="20")],r[:1])

    def test_cycles_shared_nodes_and_indirect_not_traversed(self):
        claims=[self.claim("ab","a","b"),self.claim("ac","a","c"),self.claim("bd","b","d"),
                self.claim("cd","c","d"),self.claim("da","d","a"),
                self.claim("ax","a","x",scope="indirect_control")]
        g=self.graph(claims,[self.review(c) for c in claims])
        h=hierarchy(g,focal="a")
        self.assertEqual(h["entities"],["b","c","d"])
        self.assertEqual(h["unique_count"],3)
        self.assertEqual(len(h["cycles"]),2)
        self.assertIsNone(h["ultimate_parent"])
        self.assertIsNone(h["aggregate_ownership_percent"])
        self.assertTrue(hierarchy(g,focal="a",max_steps=1)["truncated"])
        self.assertTrue(hierarchy(g,focal="a",max_depth=1)["depth_limited"])

    def test_completed_events_are_explicit_and_dated(self):
        e=self.evidence("event",effective_from=None,effective_until=None)
        event=CorporateEvent(e,"acquisition","2025-01-20","identity","rights")
        def history(through,cutoff=LATE):
            return event_history([event],[self.review(event)],public_cutoff=cutoff,
                                 knowledge_cutoff=LATE,through_date=through)
        self.assertEqual(history("2025-01-19"),[])
        self.assertEqual(history("2025-02-01",START),[])
        self.assertEqual(history("2025-02-01")[0]["status"],"confirmed")
        with self.assertRaises(ValueError):
            CorporateEvent(e,"divestiture","2026-01-01","identity","rights")


    def test_review_binds_classification_basis_and_percentage(self):
        c=self.claim("c",scope="direct_equity",basis="ordinary shares",percent="60")
        review=self.review(c)
        for changed in (replace(c,percent="70"),replace(c,basis="all shares"),
                        replace(c,scope="direct_voting")):
            with self.assertRaisesRegex(ValueError,"review_without_typed_evidence"):
                self.graph([changed],[review])
        with self.assertRaisesRegex(ValueError,"review_without_typed_evidence"):
            self.graph([c],[Review("legacy","c",REV,"confirmed","Reviewer","Generic owns")])
