from datetime import datetime, timezone, timedelta
from decimal import Decimal
import unittest

from research.economic_bea_release_seed import (
    RELEASES, SERIES, PERIOD, KNOWN_NOT_BEFORE, public_reconstruction,
    known_reconstruction, reviewed_revision,
)
from research.economic_vintage_prep import Alias, Indicator, Vintage
from datetime import date


class BeaOriginalReleaseTests(unittest.TestCase):
    def test_public_release_exact_boundaries(self):
        prior = None
        for r in RELEASES:
            self.assertEqual(public_reconstruction(SERIES, PERIOD,
                as_of_public=r.public_at-timedelta(microseconds=1)), prior)
            self.assertEqual(public_reconstruction(SERIES, PERIOD, as_of_public=r.public_at),r)
            prior = r

    def test_reviewed_values_and_dst(self):
        self.assertEqual([r.value for r in RELEASES], [Decimal("3.3"),Decimal("3.2"),Decimal("3.4")])
        self.assertEqual([r.public_at.hour for r in RELEASES],[13,13,12])
        eastern = datetime(2024,3,28,8,30,tzinfo=timezone(timedelta(hours=-4)))
        self.assertEqual(public_reconstruction(SERIES,PERIOD,as_of_public=eastern),RELEASES[2])

    def test_no_false_historical_local_knowledge(self):
        for r in RELEASES:
            self.assertIsNone(known_reconstruction(SERIES,PERIOD,as_of_public=r.public_at,
                                                    as_of_known=r.public_at))
            self.assertIsNone(known_reconstruction(SERIES,PERIOD,as_of_public=r.public_at,
                as_of_known=KNOWN_NOT_BEFORE-timedelta(microseconds=1)))
            self.assertEqual(known_reconstruction(SERIES,PERIOD,as_of_public=r.public_at,
                as_of_known=KNOWN_NOT_BEFORE),r)

    def test_independent_public_cutoff(self):
        self.assertEqual(known_reconstruction(SERIES,PERIOD,as_of_public=RELEASES[0].public_at,
                         as_of_known=KNOWN_NOT_BEFORE), RELEASES[0])

    def test_revision_math(self):
        def rev(r):
            return reviewed_revision(SERIES,PERIOD,as_of_public=r.public_at,
                                     as_of_known=KNOWN_NOT_BEFORE)
        self.assertIsNone(rev(RELEASES[0]))
        self.assertEqual(rev(RELEASES[1]),(RELEASES[0],RELEASES[1],Decimal("-0.1")))
        self.assertEqual(rev(RELEASES[2]),(RELEASES[1],RELEASES[2],Decimal("0.2")))

    def test_scope_and_naive_time(self):
        self.assertIsNone(public_reconstruction("nominal",PERIOD,as_of_public=KNOWN_NOT_BEFORE))
        self.assertIsNone(public_reconstruction(SERIES,"2024-Q1",as_of_public=KNOWN_NOT_BEFORE))
        with self.assertRaises(ValueError):
            public_reconstruction(SERIES,PERIOD,as_of_public=datetime(2024,3,28))
        with self.assertRaises(ValueError):
            known_reconstruction(SERIES,PERIOD,as_of_public=KNOWN_NOT_BEFORE,
                                 as_of_known=datetime(2026,12,1))

    def test_provenance_and_transcription_digest(self):
        self.assertEqual(len({r.record_sha256 for r in RELEASES}),3)
        for r in RELEASES:
            self.assertEqual(len(r.record_sha256),64)
            self.assertTrue(r.source_url.startswith("https://www.bea.gov/news/"))
            self.assertEqual(r.rights_url,"https://www.bea.gov/help/faq/147")
            self.assertEqual(r.unit,"percent")
            self.assertIn("annualized",r.basis)

    def test_no_relaxation_of_synthetic_vintage_guard(self):
        r=RELEASES[0]
        i=Indicator("bea","nipa","real_gdp","1","quarterly","percent",0,r.basis,None,"fixture")
        a=Alias("bea","USA","fixture","economy",date(2000,1,1),None,"fixture")
        with self.assertRaises(ValueError):
            Vintage(i,a,PERIOD,r.release_id,r.public_at,KNOWN_NOT_BEFORE,r.value,None,
                    r.source_url,r.record_sha256,rights="reviewed_public_domain")

    def test_bea_seed_independent_of_blocked_fred_runtime(self):
        from research.fred import fetch_fred, read_fred_snapshot
        from pathlib import Path
        import tempfile
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "legacy.json"
            path.write_bytes(b"synthetic legacy bytes")
            def denied(*args, **kwargs):
                self.fail("FRED transport invoked")
            self.assertEqual(fetch_fred("synthetic-key", path, opener=denied)["status"], "rights_blocked")
            self.assertEqual(read_fred_snapshot(path)["series"], [])
            self.assertEqual(path.read_bytes(), b"synthetic legacy bytes")
            self.assertEqual(known_reconstruction(SERIES, PERIOD, as_of_public=RELEASES[2].public_at,
                             as_of_known=KNOWN_NOT_BEFORE), RELEASES[2])
