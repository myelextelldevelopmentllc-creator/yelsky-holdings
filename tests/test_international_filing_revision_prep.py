from dataclasses import replace
from datetime import datetime, timezone, timedelta
from hashlib import sha256
import unittest

from research.international_filing_revision_prep import Family, Event, RevisionBook

UTC=timezone.utc
T=datetime(2024,1,1,tzinfo=UTC)
F=Family("opendart","00000001","fixture-annual-2023")
A="20240101000001"
B="20240102000001"
C="20240103000001"


def event(id,doc,kind,parent,day,delay=0,family=F):
    public=T+timedelta(days=day)
    return Event.from_fixture(family,id,doc,kind,parent,public,
                              public+timedelta(days=delay),"fixture review",id.encode())


class RevisionEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.a=event("a",A,"original",None,0)
        self.b=event("b",B,"amendment",A,1,2)
        self.c=event("c",C,"amendment",B,4)
    def resolve(self,events,p,k,family=F):
        return RevisionBook(tuple(events)).resolve(family,as_of_public=T+timedelta(days=p),
                                                    as_of_known=T+timedelta(days=k))
    def test_two_independent_cutoffs(self):
        for p,k in ((0,5),(5,2)):
            d=self.resolve([self.a,self.b],p,k)
            self.assertEqual(d.document,A)
            self.assertEqual(d.evidence,(self.a,))
        self.assertEqual(self.resolve([self.a,self.b],1,3).document,B)
        self.assertEqual(self.resolve([self.c,self.a,self.b],5,5).document,C)
    def test_missing_parent_and_conflicting_branches(self):
        self.assertEqual(self.resolve([self.b],5,5).status,"unresolved")
        fork=event("fork",C,"amendment",A,4)
        self.assertEqual(self.resolve([self.a,self.b,fork],5,5).status,"unresolved")
        simultaneous=event("other",C,"amendment",A,1)
        self.assertEqual(self.resolve([self.a,self.b,simultaneous],5,5).status,"unresolved")
    def test_later_observed_child_without_ancestor(self):
        delayed=event("late",B,"amendment",A,1,10)
        d=self.resolve([self.a,delayed,self.c],5,5)
        self.assertEqual(d.status,"unresolved")
        self.assertIsNone(d.document)
    def test_withdrawal_blocks_family_and_not_backdated(self):
        w=event("w",A,"withdrawal",A,5,2)
        self.assertEqual(self.resolve([self.a,self.b,w],5,6).document,B)
        d=self.resolve([self.a,self.b,w],5,7)
        self.assertEqual((d.status,d.document),("withdrawn",None))
        later=event("later",C,"amendment",B,8)
        self.assertEqual(self.resolve([self.a,self.b,w,later],9,9).status,"unresolved")
    def test_cross_family_conflict_and_no_namespace_mix(self):
        other=Family("opendart","00000002","fixture-other")
        collision=event("x",A,"original",None,2,family=other)
        self.assertEqual(self.resolve([self.a,collision],1,4).document,A)
        self.assertEqual(self.resolve([self.a,collision],4,4).status,"unresolved")
        jp=Family("edinet","E00001","fixture")
        j=event("jp","S0000001","original",None,0,family=jp)
        self.assertEqual(self.resolve([self.a,j],4,4).document,A)
        self.assertEqual(self.resolve([self.a,j],4,4,jp).document,"S0000001")
    def test_duplicate_evidence_and_conflicts(self):
        self.assertEqual(RevisionBook((self.a,self.a)).events,(self.a,))
        with self.assertRaises(ValueError):
            RevisionBook((self.a,replace(self.a,evidence="different")))
        self.assertEqual(self.a.evidence_sha256,sha256(b"a").hexdigest())
    def test_invalid_input_and_no_production(self):
        for kw in (dict(rights="approved"),dict(known_at=T-timedelta(seconds=1)),
                   dict(public_at=datetime(2024,1,1)),dict(evidence_sha256="bad"),
                   dict(parent=B),dict(document="S0000001")):
            with self.subTest(kw=kw),self.assertRaises(ValueError):
                replace(self.a,**kw)
        d=self.resolve([self.a],0,0)
        self.assertFalse(d.production_eligible)
        self.assertEqual(self.resolve([],0,0).status,"unknown")
    def test_cycle_and_unknown_withdrawal_target(self):
        cycle=event("cycle",A,"amendment",B,4)
        self.assertEqual(self.resolve([self.a,self.b,cycle],5,5).status,"unresolved")
        w=event("w",C,"withdrawal",C,4)
        self.assertEqual(self.resolve([self.a,w],5,5).status,"unresolved")

    def test_conflicting_parent_references_are_visible_only_after_both_cutoffs(self):
        other=Family("opendart","00000002","fixture-other")
        foreign=event("foreign",B,"amendment",A,2,2,family=other)
        self.assertEqual(self.resolve([self.a,foreign],3,5).status,"unresolved")
        self.assertEqual(self.resolve([self.a,foreign],5,3).document,A)
        self.assertEqual(self.resolve([self.a,foreign],1,5).document,A)
        d=self.resolve([self.a,foreign],5,5)
        self.assertEqual(d.status,"unresolved")
        self.assertEqual(d.evidence,(self.a,foreign))
        self.assertEqual(self.resolve([self.a,foreign],5,5,other).evidence,(self.a,foreign))
