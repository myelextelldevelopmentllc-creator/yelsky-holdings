from datetime import date,datetime,timezone
from decimal import Decimal
import unittest
from research.economic_vintage_prep import Alias, Geography, Indicator, Vintage, VintageBook
from research.economic_coverage_audit import CohortMember,audit_coverage

def stamp(y,m,d):
    return datetime(y,m,d,tzinfo=timezone.utc)

I=Indicator("fixture","data","GDP","1","annual","USD",0,"nominal","USD","fixture")
A=Alias("fixture","AAA","a","economy",date(2000,1,1),None,"fixture")
B=Alias("fixture","BBB","b","territory",date(2000,1,1),None,"fixture")
G=Alias("fixture","ALL","all","aggregate",date(2000,1,1),None,"fixture")
COHORT=(CohortMember("a","economy","fixture"),CohortMember("b","territory","fixture"),
        CohortMember("c","economy","fixture"),CohortMember("all","aggregate","fixture"))
NOW=stamp(2025,1,1)

def vintage(alias,period,release,public,known,value):
    return Vintage(I,alias,period,release,public,known,value,
                   "not reported" if value is None else None,"fixture","a"*64)

class CoverageTests(unittest.TestCase):
    def setUp(self):
        self.a=vintage(A,"2023","a",stamp(2024,1,1),stamp(2024,1,2),Decimal(0))
        self.b=vintage(B,"2023","b",stamp(2024,1,1),stamp(2024,1,2),None)
        self.r=vintage(A,"2023","r",stamp(2024,3,1),stamp(2024,4,1),None)
        self.book=VintageBook(Geography([A,B,G]),[self.a,self.b,self.r])
    def audit(self,**kw):
        return audit_coverage(self.book,I,**(dict(cohort=COHORT,periods=("2023",),
                   as_of_public=NOW,as_of_known=NOW)|kw))
    def test_explicit_denominator_and_missingness(self):
        result=self.audit(as_of_public=stamp(2024,2,1))
        self.assertEqual(result.counts,{"reported":1,"not_reported":1,"not_available":1,
                                      "classification_conflict":0,"aggregate_excluded":1})
        self.assertEqual(result.coverage_fraction,(1,3))
        self.assertFalse(result.worldwide_coverage_verified)
        self.assertEqual(result.cells[0].digest,"a"*64)
    def test_later_null_revision_and_independent_cutoffs(self):
        self.assertEqual(self.audit(as_of_known=stamp(2024,3,1)).cells[0].release_id,"a")
        self.assertEqual(self.audit(as_of_public=stamp(2024,2,1)).cells[0].release_id,"a")
        self.assertEqual(self.audit().cells[0].release_id,"r")
        self.assertEqual(self.audit().coverage_fraction,(0,3))
    def test_aggregate_excluded_without_release(self):
        result=self.audit(cohort=(COHORT[-1],))
        self.assertEqual(result.denominator,0)
        self.assertIsNone(result.coverage_rate)
    def test_classification_conflict_remains_in_denominator(self):
        result=self.audit(cohort=(CohortMember("b","economy","conflict fixture"),))
        self.assertEqual(result.counts["classification_conflict"],1)
        self.assertEqual(result.coverage_fraction,(0,1))
    def test_multi_period_grid(self):
        result=self.audit(periods=("2022","2023"))
        self.assertEqual(result.denominator,6)
        self.assertEqual(result.counts["not_available"],4)
        self.assertEqual(result.counts["aggregate_excluded"],2)
    def test_invalid_grid_and_cutoffs(self):
        for kw in (dict(periods=("2023","2023")),dict(periods=("2025",)),
                   dict(periods=("2023-Q1",)),dict(periods=("0000",)),
                   dict(cohort=(COHORT[0],COHORT[0])),dict(cohort=()),
                   dict(as_of_known=datetime(2025,1,1))):
            with self.subTest(kw=kw),self.assertRaises(ValueError):
                self.audit(**kw)

    def test_period_end_day_not_complete(self):
        for key in ("as_of_public","as_of_known"):
            with self.assertRaises(ValueError):
                self.audit(**{key:stamp(2023,12,31)})
    def test_false_aggregate_cannot_hide_eligible_economy(self):
        with self.assertRaises(ValueError):
            self.audit(cohort=(CohortMember("a","aggregate","wrong fixture"),))
    def test_rate_independent_of_ambient_precision(self):
        from decimal import localcontext, Inexact
        with localcontext() as ctx:
            ctx.prec=3
            ctx.traps[Inexact]=True
            result=self.audit(as_of_public=stamp(2024,2,1))
            self.assertEqual(result.coverage_rate,Decimal("0.3333333333333333333333333333"))
