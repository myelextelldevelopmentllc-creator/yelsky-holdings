"""Synthetic annual capacity results only. No provider or publication fixtures."""
from dataclasses import replace
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, localcontext
import unittest
from zoneinfo import ZoneInfo

from research.auction_vintages import AuctionBook, AuctionVintage, Clearing, Market


def utc(month, day):
    return datetime(2025, month, day, tzinfo=timezone.utc)


class AuctionTests(unittest.TestCase):
    def setUp(self):
        self.v = AuctionVintage("auction-1", "base", 2027, utc(1, 10), "original",
                                utc(1, 12), utc(1, 15), "fixture-1", "a"*64)
        self.revision = replace(self.v, vintage_id="correction", released_at=utc(2, 12),
                                known_at=utc(2, 15), evidence_id="fixture-2", digest="b"*64)
        self.market = Market("zone-A", "map-1", "annual", "UCAP", "clearing_price", "USD/MW-day")
        self.a = Clearing(self.v, self.market, "one", Decimal("10.125"))
        self.b = Clearing(self.revision, self.market, "two", Decimal("9.625"))
        self.cutoffs = {"public_cutoff": utc(2, 12), "knowledge_cutoff": utc(2, 15)}

    def select(self, book, **kwargs):
        return book.select("auction-1", self.market, **(self.cutoffs | kwargs))

    def compare(self, a, b):
        return AuctionBook([b, a]).compare(a, b, **self.cutoffs)

    def test_independent_cutoffs_and_pinned_revision(self):
        book = AuctionBook([self.b, self.a])
        tick = timedelta(microseconds=1)
        self.assertIsNone(self.select(book, public_cutoff=self.v.released_at-tick))
        self.assertEqual(self.select(book, public_cutoff=self.revision.released_at-tick), self.a)
        self.assertEqual(self.select(book, knowledge_cutoff=self.revision.known_at-tick), self.a)
        self.assertEqual(self.select(book), self.b)
        self.assertEqual(self.select(book, vintage_id="original"), self.a)
        self.assertIsNone(self.select(book, vintage_id="unknown"))
        for wrong in (replace(self.b, value=Decimal("0")), replace(self.b, record_id="other")):
            with self.assertRaises(ValueError):
                book.compare(self.a, wrong, **self.cutoffs)
        with self.assertRaises(ValueError):
            book.compare(self.a, self.b, public_cutoff=utc(2, 11), knowledge_cutoff=utc(2, 15))

    def test_revision_provenance_and_precision(self):
        change = self.compare(self.a, self.b)
        self.assertEqual((change.axis, change.delta), ("vintage", Decimal("-0.500")))
        self.assertEqual(change.earlier.vintage.digest, self.v.digest)
        self.assertEqual(change.later.record_id, "two")
        self.assertEqual(change.knowledge_cutoff, self.revision.known_at)
        self.assertEqual(change.rights, "synthetic_internal_only")
        self.assertNotIn("10.125", repr(change))
        with localcontext() as ctx:
            ctx.prec = 2
            amount = Decimal("999999999999999999.000000000001")
            large = self.compare(replace(self.a, value=Decimal("0")), replace(self.b, value=amount))
            self.assertEqual(large.delta, amount)

    def test_delivery_year_and_capacity_measure(self):
        self.assertEqual(self.v.delivery, (date(2027, 6, 1), date(2028, 6, 1)))
        market = replace(self.market, measure="cleared_capacity", unit="MW")
        later = replace(self.revision, auction_id="auction-2", delivery_year=2028)
        result = self.compare(replace(self.a, market=market),
                              replace(self.b, market=market, vintage=later, value=Decimal("0")))
        self.assertEqual((result.axis, result.delta), ("delivery_year", Decimal("-10.125")))
        self.assertEqual(result.later.market.unit, "MW")
        self.assertEqual(self.compare(self.a, replace(self.b, value=self.a.value)).delta, Decimal("0"))

    def test_withdrawn_and_absent_never_reuse_old_observations(self):
        missing = replace(self.b, value=None, missing_reason="withdrawn")
        self.assertIsNone(self.compare(self.a, missing).delta)
        self.assertEqual(self.select(AuctionBook([self.a, missing])).missing_reason, "withdrawn")
        other = replace(self.b, market=replace(self.market, zone="zone-B"))
        self.assertIsNone(self.select(AuctionBook([self.a, other])))
        self.assertIsNone(self.select(AuctionBook([])))

    def test_mixed_markets_or_wrong_comparison_axis(self):
        for patch in ({"zone": "zone-B"}, {"zone_version": "map-2"}, {"product": "seasonal"},
                      {"capacity_basis": "ICAP"}, {"measure": "cleared_capacity", "unit": "MW"}):
            with self.subTest(patch=patch), self.assertRaisesRegex(ValueError, "market"):
                self.compare(self.a, replace(self.b, market=replace(self.market, **patch)))
        for patch in ({"delivery_year": 2027}, {"delivery_year": 2026},
                      {"delivery_year": 2028, "auction_kind": "incremental"}):
            with self.assertRaises(ValueError):
                self.compare(self.a, replace(self.b, vintage=replace(self.revision, auction_id="other", **patch)))
        with self.assertRaisesRegex(ValueError, "later vintage"):
            self.compare(self.b, self.a)

    def test_conflicting_metadata_or_duplicate_slots(self):
        for patch in ({"delivery_year": 2028}, {"closed_at": utc(1, 9)}, {"auction_kind": "incremental"},
                      {"vintage_id": "original"}, {"released_at": self.v.released_at},
                      {"evidence_id": self.v.evidence_id}):
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                AuctionBook([self.a, replace(self.b, vintage=replace(self.revision, **patch))])
        for duplicate in (self.a, replace(self.a, value=Decimal("90")),
                          replace(self.a, record_id="two"), replace(self.a, market=replace(self.market, zone="B"))):
            with self.assertRaisesRegex(ValueError, "duplicate"):
                AuctionBook([self.a, duplicate])

    def test_timestamps_and_delivery_boundaries(self):
        eastern = ZoneInfo("America/New_York")
        close = datetime(2027, 6, 1, 4, tzinfo=timezone.utc)
        edition = replace(self.v, closed_at=close-timedelta(microseconds=1), released_at=close, known_at=close)
        with self.assertRaises(ValueError):
            replace(edition, closed_at=close)
        fold = datetime(2025, 11, 2, 1, 30, tzinfo=eastern)
        v = replace(self.v, released_at=fold, known_at=fold.replace(fold=1))
        self.assertEqual(v.known_at-v.released_at, timedelta(hours=1))
        with self.assertRaises(ValueError):
            replace(v, released_at=datetime(2025, 3, 9, 2, 30, tzinfo=eastern))
        for patch in ({"known_at": utc(1, 11)}, {"released_at": utc(1, 9)},
                      {"closed_at": datetime(2024, 1, 1)}, {"delivery_year": True}, {"delivery_year": 9999}):
            with self.assertRaises(ValueError):
                replace(self.v, **patch)
        with self.assertRaises(ValueError):
            self.select(AuctionBook([]), public_cutoff=datetime(2025, 1, 11))

    def test_reject_unqualified_metadata_and_nonfixture_rights(self):
        for patch in ({"unit": "USD/MWh"}, {"measure": "cleared_capacity"}, {"capacity_basis": "unknown"},
                      {"zone": ""}, {"zone_version": " "}, {"product": "test\n"}):
            with self.assertRaises(ValueError):
                replace(self.market, **patch)
        for patch in ({"source": "external"}, {"rights": "public"}, {"auction_id": "A "},
                      {"evidence_id": ""}, {"digest": "0"*63}, {"vintage_id": None}):
            with self.assertRaises(ValueError):
                replace(self.v, **patch)

    def test_reject_bad_values_and_unqualified_missingness(self):
        for value in (None, True, "1", 0, 3.14, Decimal("NaN"), Decimal("Infinity"), Decimal("-0.1"),
                      Decimal("1e-13"), Decimal("1e18")):
            with self.assertRaises(ValueError):
                replace(self.a, value=value)
        with self.assertRaises(ValueError):
            replace(self.a, missing_reason="unknown")
        with self.assertRaises(ValueError):
            replace(self.a, record_id=" ")


if __name__ == "__main__":
    unittest.main()
