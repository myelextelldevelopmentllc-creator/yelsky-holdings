from dataclasses import replace
from datetime import date,datetime,timedelta,timezone
from decimal import Decimal,localcontext
from fractions import Fraction
import unittest
from research.economic_vintage_prep import Alias,Geography,Indicator,Vintage,VintageBook
from research.economic_discrepancy_prep import ComparisonRule,compare

T=datetime(2024,1,1,tzinfo=timezone.utc)
NOW=T+timedelta(days=60)
A=Indicator("a","fixture","GDP","v1","annual","USD",3,"nominal","USD","definition A")
B=replace(A,source="b",scale=0,definition="definition B")
GA=Alias("a","AAA","a","economy",date(2000,1,1),None,"fixture")
GB=replace(GA,source="b")
RULE=ComparisonRule(A,B,"synthetic reviewed equivalence",T,T,Decimal("0.01"),timedelta(days=7))

def row(i,g,value,days=0,delay=0):
    p=T+timedelta(days=days)
    return Vintage(i,g,"2023",str(days),p,p+timedelta(days=delay),value,
                   "missing" if value is None else None,"fixture","a"*64)

class DiscrepancyTests(unittest.TestCase):
    def audit(self,rows,rule=RULE,**kw):
        book=VintageBook(Geography([GA,GB]),rows)
        return compare(book,rule,"a","2023",**(dict(as_of_public=NOW,as_of_known=NOW)|kw))
    def test_exact_scale_and_tolerance_boundary(self):
        a=row(A,GA,Decimal("1.234"))
        b=row(B,GB,Decimal("1234.01"))
        with localcontext() as ctx:
            ctx.prec=2
            d=self.audit([a,b])
        self.assertEqual(d.status,"within_tolerance")
        self.assertEqual(d.absolute_difference,Fraction(1,100))
        self.assertEqual((d.left,d.right),(a,b))
        self.assertFalse(d.production_eligible)
    def test_discrepancy_no_winner(self):
        d=self.audit([row(A,GA,Decimal("-1")),row(B,GB,Decimal("1000"))])
        self.assertEqual(d.status,"discrepancy_requires_review")
        self.assertEqual(d.absolute_difference,2000)
    def test_missing_null_and_late_revision(self):
        a=row(A,GA,Decimal("1"))
        b=row(B,GB,Decimal("1000"))
        revision=row(B,GB,None,3,10)
        self.assertEqual(self.audit([a]).status,"missing_release")
        self.assertEqual(self.audit([a,b,revision]).status,"not_reported")
        self.assertEqual(self.audit([a,b,revision],as_of_known=T+timedelta(days=7)).status,"within_tolerance")
    def test_rule_not_visible_before_review(self):
        rule=replace(RULE,known_at=T+timedelta(days=3))
        d=self.audit([row(A,GA,Decimal("1"))],rule,as_of_known=T)
        self.assertEqual(d.status,"rule_unavailable")
        self.assertIsNone(d.rule)
        self.assertIsNone(d.left)
    def test_release_gap_and_context(self):
        self.assertEqual(self.audit([row(A,GA,Decimal("1")),row(B,GB,Decimal("1000"),8)]).status,
                         "release_gap_requires_review")
        for b in (replace(B,basis="real"),replace(B,currency="EUR"),replace(B,frequency="quarterly"),
                  replace(B,unit="percent"),replace(B,source="a")):
            with self.assertRaises(ValueError):
                replace(RULE,right=b)
    def test_numeric_bounds_and_rule_rights(self):
        for kw in (dict(tolerance=Decimal("-1")),dict(tolerance=Decimal("NaN")),
                   dict(tolerance=Decimal("1e1000")),dict(rights="approved")):
            with self.assertRaises(ValueError):
                replace(RULE,**kw)
        with self.assertRaises(ValueError):
            self.audit([row(A,GA,Decimal("1e1000")),row(B,GB,Decimal(1))])
