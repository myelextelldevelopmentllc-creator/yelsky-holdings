from datetime import datetime, timedelta, timezone
import unittest
from research.economic_bls_payroll_seed import (
    FACTS, SERIES, FEB, MAR, APR, KNOWN_NOT_BEFORE, publisher_replay, local_replay, revision,
)


class PayrollSeedTests(unittest.TestCase):
    def test_original_release_boundaries(self):
        self.assertIsNone(publisher_replay(SERIES,"2024-01",as_of_public=FEB.public_at-timedelta(microseconds=1)))
        for release, value in ((FEB,353000),(MAR,229000),(APR,256000)):
            self.assertEqual(publisher_replay(SERIES,"2024-01",as_of_public=release.public_at).change_jobs,value)
        self.assertEqual(publisher_replay(SERIES,"2024-01",as_of_public=MAR.public_at-timedelta(microseconds=1)).change_jobs,353000)

    def test_dst_and_exact_source_timestamps(self):
        self.assertEqual(FEB.public_at.hour,13)
        self.assertEqual(MAR.public_at.hour,13)
        self.assertEqual(APR.public_at.hour,12)
        est = timezone(timedelta(hours=-5))
        self.assertEqual(publisher_replay(SERIES,"2024-01",as_of_public=MAR.public_at.astimezone(est)).change_jobs,229000)

    def test_local_knowledge_not_backdated(self):
        for known in (APR.public_at, KNOWN_NOT_BEFORE-timedelta(microseconds=1)):
            self.assertIsNone(local_replay(SERIES,"2024-01",as_of_public=APR.public_at,as_of_known=known))
        self.assertEqual(local_replay(SERIES,"2024-01",as_of_public=FEB.public_at,as_of_known=KNOWN_NOT_BEFORE).change_jobs,353000)

    def test_revision_exact_jobs_and_period_isolation(self):
        for period, release, value in (("2024-01",MAR,-124000),("2024-01",APR,27000),("2024-02",APR,-5000)):
            old,new,delta=revision(SERIES,period,as_of_public=release.public_at,as_of_known=KNOWN_NOT_BEFORE)
            self.assertEqual(delta,value)
            self.assertEqual(old.period,new.period)
        self.assertIsNone(revision(SERIES,"2024-03",as_of_public=APR.public_at,as_of_known=KNOWN_NOT_BEFORE))

    def test_scope_and_no_extrapolation(self):
        self.assertIsNone(publisher_replay("unemployment_rate","2024-01",as_of_public=APR.public_at))
        self.assertIsNone(publisher_replay(SERIES,"2024-02",as_of_public=FEB.public_at))
        self.assertIsNone(publisher_replay(SERIES,"2024-01",as_of_public=APR.public_at+timedelta(microseconds=1)))
        self.assertIsNone(local_replay(SERIES,"2024-01",as_of_public=APR.public_at+timedelta(days=1),as_of_known=KNOWN_NOT_BEFORE))

    def test_provenance_and_digest(self):
        self.assertEqual(len(FACTS),6)
        self.assertEqual(len({(r.release.release_id,r.period) for r in FACTS}),6)
        self.assertEqual(len({r.record_digest for r in FACTS}),6)
        for r in FACTS:
            self.assertTrue(r.release.url.startswith("https://www.bls.gov/"))
            self.assertEqual(len(r.record_digest),64)
            self.assertEqual(r.unit,"jobs")
            self.assertTrue(r.locator)

    def test_naive_time_rejected(self):
        with self.assertRaises(ValueError):
            publisher_replay(SERIES,"2024-01",as_of_public=datetime(2024,4,5))
        with self.assertRaises(ValueError):
            local_replay(SERIES,"2024-01",as_of_public=APR.public_at,as_of_known=datetime(2026,12,1))
