from dataclasses import replace
from datetime import date, datetime, timezone, timedelta
from decimal import Decimal
import unittest

from research.economic_vintage_prep import Alias, Geography, Indicator, Vintage, VintageBook


def stamp(y, m, d):
    return datetime(y, m, d, tzinfo=timezone.utc)


class EconomicVintagePreparationTests(unittest.TestCase):
    def setUp(self):
        self.a = Alias("fixture", "AAA", "econ-a", "economy", date(1990,1,1), None, "synthetic alias")
        self.b = replace(self.a, code="BBB", economy="econ-b", kind="territory")
        self.c = replace(self.a, code="ALL", economy="aggregate", kind="aggregate")
        self.geo = Geography([self.a, self.b, self.c])
        self.i = Indicator("fixture", "macro", "growth", "1", "annual", "percent", 0,
                           "real annual change", None, "synthetic definition")
        self.first = Vintage(self.i, self.a, "2009", "r1", stamp(2010,2,1), stamp(2010,2,3),
                             Decimal("-2.1"), None, "synthetic release", "a"*64)
        self.revised = replace(self.first, release_id="r2", public_at=stamp(2010,5,1),
                               known_at=stamp(2010,5,5), value=Decimal("-3.2"), digest="b"*64)

    def get(self, book, public, known):
        return book.select(self.i, "econ-a", "2009", as_of_public=public, as_of_known=known)

    def test_independent_cutoffs_and_exact_boundary(self):
        book = VintageBook(self.geo, [self.revised, self.first, self.first])
        self.assertIsNone(self.get(book, stamp(2010,2,1), stamp(2010,2,2)))
        self.assertEqual(self.get(book, stamp(2010,5,1), stamp(2010,5,4)), self.first)
        self.assertEqual(self.get(book, stamp(2010,4,30), stamp(2010,5,6)), self.first)
        self.assertEqual(self.get(book, stamp(2010,5,1), stamp(2010,5,5)), self.revised)
        self.assertIsNone(self.get(book, stamp(2010,1,1), stamp(2010,5,5)))

    def test_null_revision_is_not_old_value(self):
        missing = replace(self.revised, value=None, missing_reason="withdrawn")
        book = VintageBook(self.geo, [self.first, missing])
        self.assertIsNone(self.get(book, stamp(2010,6,1), stamp(2010,6,1)).value)

    def test_coverage_and_aggregate_exclusion(self):
        b = replace(self.first, alias=self.b, value=None, missing_reason="not reported")
        c = replace(self.first, alias=self.c, value=Decimal("100"))
        book = VintageBook(self.geo, [self.first, b, c])
        result = book.comparison(self.i, "2009", ["econ-a", "econ-b", "aggregate", "unknown"],
                                 as_of_public=stamp(2010,3,1), as_of_known=stamp(2010,3,1))
        self.assertEqual(result["requested"], 4)
        self.assertEqual(result["counts"], {"reported":1, "not_reported":1,
                         "aggregate_excluded":1, "not_available":1})
        self.assertIsNone(result["rows"]["aggregate"][1])
        with self.assertRaises(ValueError):
            book.comparison(self.i, "2009", ["econ-a"]*2, as_of_public=stamp(2010,3,1),
                            as_of_known=stamp(2010,3,1))

    def test_alias_reuse_and_overlap(self):
        old = replace(self.a, end=date(2000,1,1))
        new = replace(self.a, start=date(2000,1,1), economy="econ-new")
        geo = Geography([old, new])
        self.assertEqual(geo.resolve("fixture","AAA",date(1999,12,31)), old)
        self.assertEqual(geo.resolve("fixture","AAA",date(2000,1,1)), new)
        self.assertIsNone(geo.resolve("other","AAA",date(2000,1,1)))
        with self.assertRaises(ValueError):
            Geography([old, replace(new,start=date(1999,1,1))])
        with self.assertRaises(ValueError):
            VintageBook(geo, [self.first])

    def test_conflicting_geographic_classification(self):
        with self.assertRaises(ValueError):
            Geography([self.a, replace(self.a, source="other", kind="aggregate")])
        Geography([replace(self.a, end=date(2000,1,1)),
                   replace(self.a, source="other", start=date(2000,1,1), kind="territory")])

    def test_reject_conflicting_versions_and_release_ids(self):
        for row in (replace(self.first, value=Decimal("4")),
                    replace(self.revised, release_id="r1"),
                    replace(self.first, release_id="other"),
                    replace(self.first, indicator=replace(self.i, unit="index"))):
            with self.assertRaises(ValueError):
                VintageBook(self.geo,[self.first,row])

    def test_no_cross_version_or_unit_mixing(self):
        other = replace(self.i, version="2", unit="index")
        book = VintageBook(self.geo,[self.first, replace(self.first, indicator=other, value=Decimal("99"))])
        self.assertEqual(self.get(book, stamp(2010,6,1), stamp(2010,6,1)).value, Decimal("-2.1"))

    def test_metadata_and_rights_fail_closed(self):
        for changes in ({"rights":"unknown"}, {"digest":"bad"}, {"value":Decimal("NaN")},
                        {"value":0}, {"value":None}, {"known_at":stamp(2010,1,1)},
                        {"public_at":datetime(2010,2,1)}, {"period":"2009-Q4"},
                        {"period":"2010"}, {"evidence":""}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                replace(self.first, **changes)

    def test_quarter_and_timezone(self):
        i = replace(self.i, frequency="quarterly")
        r = replace(self.first, indicator=i, period="2010-Q1", public_at=stamp(2010,4,1),
                    known_at=stamp(2010,4,2))
        book = VintageBook(self.geo,[r])
        local = datetime(2010,4,1,20,tzinfo=timezone(timedelta(hours=-4)))
        self.assertEqual(book.select(i,"econ-a","2010-Q1",as_of_public=r.public_at,as_of_known=local),r)
        with self.assertRaises(ValueError):
            book.select(i,"econ-a","2010-Q1",as_of_public=datetime(2010,4,1),as_of_known=local)


if __name__ == "__main__":
    unittest.main()
