from dataclasses import replace
from datetime import date,datetime,timezone,timedelta
from decimal import Decimal
import unittest
from research.economic_release_calendar_prep import (
    ScheduleEvidence,select_schedule,bea_notice_replay,BEA_NOTICES,
    ADVANCE,SECOND,REVIEW_BOUND,utc,
)
from research.economic_quality_quarantine_prep import review_pair
from research.economic_vintage_prep import Alias,Geography,Indicator,Vintage,VintageBook
from research.economic_discrepancy_prep import ComparisonRule

T=utc(2024,1,1)

def fixture(rev,state,day,public,known,at=None):
    return ScheduleEvidence("fixture:gdp",rev,state,day,at,None,public,known,"fixture")

class CalendarTests(unittest.TestCase):
    def select(self,rows,p,k):
        return select_schedule(tuple(rows),"fixture:gdp",as_of_public=p,as_of_known=k)
    def test_reschedule_does_not_backdate(self):
        a=fixture("a","scheduled",date(2024,1,3),T,T,utc(2024,1,3,13,30))
        b=fixture("b","rescheduled_pending",None,utc(2024,1,2),utc(2024,1,4))
        self.assertEqual(self.select([a,b],utc(2024,1,3),utc(2024,1,3)).selected,a)
        self.assertEqual(self.select([a,b],utc(2024,1,2),utc(2024,1,4)).selected,b)
        self.assertEqual(self.select([a,b],T,utc(2024,1,4)).selected,a)
    def test_elapsed_schedule_not_publication(self):
        a=fixture("a","scheduled",date(2024,1,3),T,T,utc(2024,1,3,13,30))
        at=utc(2024,1,3,13,30)
        d=self.select([a],at,at)
        self.assertEqual(d.status,"scheduled_time_elapsed_unverified")
        self.assertFalse(d.data_availability_verified)
        day_only=replace(a,scheduled_at=None)
        self.assertEqual(self.select([day_only],utc(2024,1,4),utc(2024,1,4)).status,"scheduled_date_only_unverified")
    def test_cancel_and_conflict(self):
        a=fixture("a","scheduled",date(2024,1,3),T,T)
        b=fixture("b","cancelled",None,utc(2024,1,2),utc(2024,1,2))
        self.assertEqual(self.select([a,b],utc(2024,1,4),utc(2024,1,4)).status,"cancelled")
        self.assertEqual(self.select([a,replace(a,revision="c")],T,T).status,"conflict_requires_review")
        self.assertEqual(self.select([a,a],T,T).selected,a)
    def test_actual_requires_exact_evidence(self):
        at=utc(2024,1,3,13,30)
        a=ScheduleEvidence("fixture:gdp","a","published",None,None,None,at,at,"fixture",
                           observed_publication_at=at)
        self.assertEqual(self.select([a],at,at).status,"published")
        self.assertFalse(self.select([a],at,at).data_availability_verified)
        self.assertEqual(a.observed_publication_at,at)
        with self.assertRaises(ValueError):
            replace(a,observed_publication_at=None)
        with self.assertRaises(ValueError):
            fixture("a","published",date(2024,1,3),at,at,at)
        with self.assertRaises(ValueError):
            replace(a,observed_publication_at=at+timedelta(seconds=1))
        with self.assertRaises(ValueError):
            replace(a,state="cancelled")
        with self.assertRaises(ValueError):
            replace(a,rights="approved")
    def test_actual_bea_notice_boundaries(self):
        self.assertIsNone(bea_notice_replay(ADVANCE,as_of_public=utc(2026,1,7),as_of_known=REVIEW_BOUND))
        self.assertIsNone(bea_notice_replay(ADVANCE,as_of_public=utc(2026,1,8,5),as_of_known=REVIEW_BOUND-timedelta(seconds=1)))
        self.assertIsNone(bea_notice_replay(ADVANCE,as_of_public=utc(2026,1,8,4,59),as_of_known=REVIEW_BOUND))
        a=bea_notice_replay(ADVANCE,as_of_public=utc(2026,1,8,5),as_of_known=REVIEW_BOUND)
        self.assertEqual((a.prior_day,a.target_day),(date(2026,1,29),date(2026,2,20)))
        self.assertEqual(bea_notice_replay(SECOND,as_of_public=utc(2026,1,8,5),as_of_known=REVIEW_BOUND).state,"rescheduled_pending")
        self.assertEqual(bea_notice_replay(SECOND,as_of_public=utc(2026,1,16,5),as_of_known=REVIEW_BOUND).target_at,utc(2026,3,13,12,30))
        published=bea_notice_replay(ADVANCE,as_of_public=utc(2026,2,20,13,30),as_of_known=REVIEW_BOUND)
        self.assertEqual(published.state,"published")
        self.assertIsNone(published.target_at)
        self.assertEqual(published.observed_publication_at,utc(2026,2,20,13,30))
        self.assertIsNone(bea_notice_replay(SECOND,as_of_public=utc(2026,1,8,4,59),as_of_known=REVIEW_BOUND))
        self.assertIsNone(bea_notice_replay(ADVANCE,as_of_public=utc(2026,2,21),as_of_known=REVIEW_BOUND))
        self.assertEqual(len({r.record_digest for r in BEA_NOTICES}),4)

    def test_observed_publication_can_follow_plan_and_be_known_later(self):
        scheduled=fixture("a","scheduled",date(2024,1,3),T,T,utc(2024,1,3,13,30))
        observed=utc(2024,1,4,14)
        notice=utc(2024,1,4,15)
        known=utc(2024,1,5)
        release=ScheduleEvidence("fixture:gdp","b","published",None,None,None,notice,known,
                                 "fixture",observed_publication_at=observed)
        self.assertEqual(self.select([scheduled,release],notice,notice).status,
                         "scheduled_time_elapsed_unverified")
        self.assertEqual(self.select([scheduled,release],notice,known).selected,release)
        self.assertFalse(self.select([scheduled,release],notice,known).data_availability_verified)

class QuarantineTests(unittest.TestCase):
    def test_pair_review_preserves_both_releases(self):
        a=Indicator("a","fixture","gdp","1","annual","percent",0,"real",None,"fixture")
        b=replace(a,source="b")
        ga=Alias("a","AAA","a","economy",date(2000,1,1),None,"fixture")
        gb=replace(ga,source="b")
        ra=Vintage(a,ga,"2023","1",T,T,Decimal("3.2"),None,"fixture","a"*64)
        rb=Vintage(b,gb,"2023","2",T,T,Decimal("3.4"),None,"fixture","b"*64)
        rule=ComparisonRule(a,b,"fixture",T,T,Decimal("0.1"),timedelta(0))
        def run(rows,r=rule):
            return review_pair(VintageBook(Geography([ga,gb]),rows),r,"a","2023",as_of_public=T,as_of_known=T)
        d=run([ra,rb])
        self.assertEqual(d.status,"hold_pair_for_review")
        self.assertEqual((d.comparison.left,d.comparison.right),(ra,rb))
        self.assertFalse(d.production_eligible)
        self.assertEqual(run([ra]).status,"insufficient_evidence")
        self.assertEqual(run([ra,rb],replace(rule,tolerance=Decimal("0.2"))).status,"no_discrepancy_in_fixture")
