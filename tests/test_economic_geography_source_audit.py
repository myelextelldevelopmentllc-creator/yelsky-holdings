from datetime import date, datetime, timezone
import unittest
from dataclasses import replace

from research.economic_geography_source_audit import (
    CENSUS_SEED, CENSUS_NAMESPACE, REVIEW_DAY, SnapshotCode, SyntheticYearChange,
    observed_code, m49_import_enabled,
)


def stamp(y,m,d):
    return datetime(y,m,d,tzinfo=timezone.utc)


LATER = {"as_of_public": stamp(2026,12,1), "as_of_known": stamp(2026,12,1)}


class GeographySourceAuditTests(unittest.TestCase):
    def test_reviewed_source_snapshot(self):
        self.assertEqual(len(CENSUS_SEED), 8)
        self.assertEqual(len({r.code for r in CENSUS_SEED}), 8)
        for row in CENSUS_SEED:
            self.assertEqual(observed_code(CENSUS_NAMESPACE,row.code,REVIEW_DAY,**LATER),row)
        self.assertEqual(observed_code(CENSUS_NAMESPACE,"5880",REVIEW_DAY,**LATER).label,"Japan")

    def test_no_historical_or_future_validity_inference(self):
        for d in (date(2000,1,1),date(2026,11,29),date(2026,12,1)):
            self.assertIsNone(observed_code(CENSUS_NAMESPACE,"5880",d,**LATER))
        self.assertIsNone(observed_code("UN-M49","5880",REVIEW_DAY,**LATER))
        self.assertIsNone(observed_code(CENSUS_NAMESPACE,"9999",REVIEW_DAY,**LATER))

    def test_separate_cutoffs_and_timezone(self):
        for key in ("as_of_public","as_of_known"):
            kwargs = dict(LATER)
            kwargs[key] = stamp(2026,11,30)
            self.assertIsNone(observed_code(CENSUS_NAMESPACE,"5880",REVIEW_DAY,**kwargs))
        with self.assertRaises(ValueError):
            observed_code(CENSUS_NAMESPACE,"5880",REVIEW_DAY,
                          as_of_public=datetime(2026,12,1),as_of_known=LATER["as_of_known"])

    def test_reject_unreviewed_source_fields(self):
        for changes in ({"namespace":"ISO"},{"code":"058"},{"source":"unknown"},
                        {"rights":"unknown"},{"observed_on":None},{"label":""}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                replace(CENSUS_SEED[0],**changes)

    def test_year_precision_is_not_an_effective_date(self):
        r = SyntheticYearChange(2004,"fictional fixture")
        self.assertEqual(r.relative_to_change(date(2003,12,31)),"before_change_year")
        self.assertEqual(r.relative_to_change(date(2004,1,1)),"unknown_within_change_year")
        self.assertEqual(r.relative_to_change(date(2004,12,31)),"unknown_within_change_year")
        self.assertEqual(r.relative_to_change(date(2005,1,1)),"after_change_year")
        with self.assertRaises(ValueError):
            replace(r,rights="actual")

    def test_m49_activation_is_blocked(self):
        self.assertFalse(m49_import_enabled())
