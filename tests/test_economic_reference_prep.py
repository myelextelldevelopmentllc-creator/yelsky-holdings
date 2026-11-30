from dataclasses import replace
from datetime import date, datetime, timezone
import unittest

from research.economic_vintage_prep import Alias
from research.economic_reference_prep import Membership, ReferenceEdition, ReferenceBook


def day(y):
    return date(y, 1, 1)


def stamp(y):
    return datetime(y, 1, 1, tzinfo=timezone.utc)


class ReferencePreparationTests(unittest.TestCase):
    def setUp(self):
        self.a = Alias("fixture", "AAA", "a", "economy", day(1990), None, "fixture")
        self.b = Alias("fixture", "BBB", "b", "territory", day(1990), None, "fixture")
        self.g = Alias("fixture", "ALL", "bloc", "aggregate", day(1990), None, "fixture")
        self.m = Membership("a", "bloc", day(2000), day(2010), True, "fixture")
        self.e = ReferenceEdition("v1", stamp(2011), stamp(2012), (self.a,self.b,self.g),
                                  (self.m,), "fixture")
        self.corrected = replace(self.e, edition="v2", public_at=stamp(2013), known_at=stamp(2014),
                                 memberships=(replace(self.m, end=day(2009)),))
        self.book = ReferenceBook((self.corrected, self.e))

    def membership(self, at, public=2015, known=2015, economy="a"):
        return self.book.membership(economy, "bloc", at, as_of_public=stamp(public),
                                    as_of_known=stamp(known))

    def test_historical_reference_revision_has_two_cutoffs(self):
        self.assertEqual(self.membership(day(2009), 2012, 2015)[0], "member")
        self.assertEqual(self.membership(day(2009), 2015, 2013)[0], "member")
        self.assertEqual(self.membership(day(2009), 2013, 2014)[0], "unknown")
        self.assertEqual(self.membership(day(2001), 2011, 2011)[0], "unknown")

    def test_half_open_and_no_negative_inference(self):
        self.assertEqual(self.membership(day(2000))[0], "member")
        self.assertEqual(self.membership(day(2009))[0], "unknown")
        self.assertEqual(self.membership(day(2005), economy="b")[0], "unknown")
        self.assertEqual(self.membership(day(2005), economy="bloc")[0], "unknown")

    def test_explicit_nonmembership_and_evidence(self):
        no = replace(self.m, member=False)
        book = ReferenceBook((replace(self.e,memberships=(no,)),))
        self.assertEqual(book.membership("a","bloc",day(2005),as_of_public=stamp(2015),
                                        as_of_known=stamp(2015)), ("nonmember",no))

    def test_alias_correction_never_visible_early(self):
        other = replace(self.a, economy="corrected")
        e = replace(self.corrected, aliases=(other,self.b,self.g), memberships=())
        book = ReferenceBook((self.e,e))
        for public,known,expected in [(2012,2015,self.a),(2015,2013,self.a),(2015,2015,other)]:
            self.assertEqual(book.resolve("fixture","AAA",day(2005),as_of_public=stamp(public),
                                          as_of_known=stamp(known)),expected)

    def test_reject_conflicts(self):
        with self.assertRaises(ValueError):
            replace(self.e,memberships=(self.m,replace(self.m,member=False)))
        with self.assertRaises(ValueError):
            ReferenceBook((self.e,replace(self.e,edition="ambiguous")))
        with self.assertRaises(ValueError):
            ReferenceBook((self.e,replace(self.corrected,edition="v1")))
        with self.assertRaises(ValueError):
            replace(self.e,rights="approved")
        with self.assertRaises(ValueError):
            replace(self.e,known_at=stamp(2010))

    def test_unknown_group_or_economy_does_not_infer(self):
        book = ReferenceBook((replace(self.e,aliases=(self.a,self.b)),))
        self.assertEqual(book.membership("a","bloc",day(2005),as_of_public=stamp(2015),
                                        as_of_known=stamp(2015)),("unknown",None))
