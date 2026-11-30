from datetime import date, datetime, timezone
from decimal import Decimal
import unittest
from research.economic_vintage_prep import Indicator, Vintage
from research.economic_reviewed_reference import (
    ACCESSIONS, CODES, EDITION, SOURCE, accession_event, code_at, membership_at, period_reference,
)


def ts(y, m, d):
    return datetime(y, m, d, tzinfo=timezone.utc)


NOW = {"as_of_public": ts(2026, 12, 1), "as_of_known": ts(2026, 12, 1)}


class ReviewedReferenceTests(unittest.TestCase):
    def test_actual_codes_and_bounds(self):
        self.assertEqual(len(CODES), 3)
        for code, name in (("BG","bulgaria"),("RO","romania"),("HR","croatia")):
            r = code_at(SOURCE, EDITION, code, date(2013,1,1), **NOW)
            self.assertEqual(r.alias.economy, name)
            self.assertTrue(r.evidence.url.startswith("https://eur-lex.europa.eu/"))
            self.assertIsNotNone(code_at(SOURCE, EDITION, code, date(2020,12,31), **NOW))
            self.assertIsNone(code_at(SOURCE, EDITION, code, date(2012,12,31), **NOW))
            self.assertIsNone(code_at(SOURCE, EDITION, code, date(2021,1,1), **NOW))

    def test_no_namespace_or_edition_guessing(self):
        for source, edition, code in (("ISO",EDITION,"HR"),(SOURCE,"latest","HR"),
                                       (SOURCE,EDITION,"HRV"),(SOURCE,EDITION,"EU")):
            self.assertIsNone(code_at(source, edition, code, date(2013,1,1), **NOW))

    def test_two_date_cutoffs(self):
        self.assertIsNone(code_at(SOURCE,EDITION,"HR",date(2013,1,1),
                                  as_of_public=ts(2012,11,28),as_of_known=NOW["as_of_known"]))
        self.assertIsNone(code_at(SOURCE,EDITION,"HR",date(2013,1,1),
                                  as_of_public=NOW["as_of_public"],as_of_known=ts(2026,11,30)))
        self.assertIsNone(code_at(SOURCE,EDITION,"HR",date(2013,1,1),
                                  as_of_public=ts(2012,12,31),as_of_known=NOW["as_of_known"]))

    def test_later_repeal_metadata_does_not_leak(self):
        early = code_at(SOURCE, EDITION, 'HR', date(2013,1,1),
                        as_of_public=ts(2014,1,1), as_of_known=NOW['as_of_known'])
        self.assertIsNone(early.alias.end)
        self.assertIsNone(early.end_evidence)
        late = code_at(SOURCE, EDITION, 'HR', date(2013,1,1), **NOW)
        self.assertEqual(late.alias.end, date(2021,1,1))
        self.assertIsNotNone(late.end_evidence)

    def test_actual_accession_and_conservative_membership(self):
        self.assertEqual(len(ACCESSIONS),3)
        a = accession_event("croatia","eu",**NOW)
        self.assertEqual(a.effective_on,date(2013,7,1))
        self.assertEqual(membership_at("croatia","eu",date(2013,6,30),**NOW),("unknown",None))
        self.assertEqual(membership_at("croatia","eu",date(2013,7,1),**NOW),("member",a))
        self.assertEqual(membership_at("croatia","eu",date(2013,11,10),**NOW),("unknown",None))
        for country in ("bulgaria","romania"):
            a = accession_event(country,"eu",**NOW)
            self.assertEqual(a.effective_on,date(2007,1,1))
        self.assertIsNone(accession_event("croatia","euro-area",**NOW))

    def test_public_confirmation_not_backdated(self):
        self.assertIsNone(accession_event("croatia","eu",
                          as_of_public=ts(2013,11,9),as_of_known=NOW["as_of_known"]))
        self.assertIsNotNone(accession_event("croatia","eu",
                          as_of_public=ts(2013,11,10),as_of_known=NOW["as_of_known"]))

    def test_period_bridge_and_no_real_observation_activation(self):
        i = Indicator(SOURCE,"trade","test","1","annual","units",0,"nominal",None,"fixture")
        row = period_reference(i,EDITION,"HR","2013",**NOW)
        self.assertEqual(row.alias.economy,"croatia")
        with self.assertRaises(ValueError):
            Vintage(i,row.alias,"2013","r",ts(2014,1,1),ts(2014,1,2),
                    Decimal("1"),None,"fixture","a"*64,rights="reviewed_legal_reference")
        with self.assertRaises(ValueError):
            period_reference(i,EDITION,"HR","2013-Q1",**NOW)
