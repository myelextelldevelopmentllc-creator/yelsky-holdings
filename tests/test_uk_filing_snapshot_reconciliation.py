from dataclasses import replace
from datetime import datetime,timezone,timedelta
import json
import unittest
from research.uk_filing_history_prep import FilingRequest
from research.uk_filing_snapshot_reconciliation import compare_fixtures

T=datetime(2026,11,30,3,tzinfo=timezone.utc)
COMPANY="00000001"


def row(tx,**kw):
    return dict(transaction_id=tx,category="accounts",type="AA",date="2024-01-01",
                links={"self":f"/company/{COMPANY}/filing-history/{tx}"})|kw


def batch(*rows):
    return [json.dumps(dict(kind="filing-history",start_index=0,items_per_page=10,
                            total_count=len(rows),items=rows)).encode()]


class UKSnapshotReconciliationTests(unittest.TestCase):
    def setUp(self):
        self.a=FilingRequest(COMPANY,T)
        self.b=FilingRequest(COMPANY,T+timedelta(minutes=5))
        self.pages=batch(row("a"),row("b"))

    def compare(self,pages=None,**kw):
        return compare_fixtures(self.a,self.pages,self.b,self.pages if pages is None else pages,
                                **(dict(as_of_known=self.b.retrieved_at)|kw))

    def test_equal_bytes_not_atomic_or_public_proof(self):
        r=self.compare()
        self.assertEqual(r.status,"observed_identical_bytes")
        self.assertFalse(r.atomicity_verified)
        self.assertFalse(r.public_availability_verified)
        self.assertEqual(r.first_page_digests,r.second_page_digests)

    def test_equal_count_different_transactions(self):
        r=self.compare(batch(row("a"),row("c")))
        self.assertEqual(r.status,"retained_metadata_changed")
        self.assertEqual(r.added_ids,("c",))
        self.assertEqual(r.absent_ids,("b",))
        self.assertFalse(hasattr(r,"withdrawn_ids"))

    def test_changed_metadata_same_ids(self):
        r=self.compare(batch(row("a",type="AA01"),row("b",annotations=[{}])))
        self.assertEqual(r.changed_ids,("a","b"))
        self.assertEqual(r.added_ids,())
        self.assertEqual(r.absent_ids,())

    def test_changes_outside_retained_fields_not_silently_equal(self):
        r=self.compare(batch(row("a",description="fixture changed"),row("b")))
        self.assertEqual(r.status,"response_bytes_changed")
        self.assertEqual(r.changed_ids,())
        self.assertNotIn("fixture changed",repr(r))

    def test_empty_not_authoritative(self):
        self.assertEqual(self.compare(batch()).status,"unbound_empty_response")

    def test_chronology_scope_and_cutoff(self):
        with self.assertRaises(ValueError):
            self.compare(as_of_known=T)
        for b in (self.a,replace(self.b,company_number="00000002"),
                  replace(self.b,retrieved_at=T+timedelta(hours=2))):
            with self.subTest(b=b),self.assertRaises(ValueError):
                compare_fixtures(self.a,self.pages,b,self.pages,as_of_known=b.retrieved_at)

    def test_both_batches_must_validate(self):
        for first,second in (([b"{}"],self.pages),(self.pages,[b"{}"]),
                             (self.pages,batch(row("a"),row("a")))):
            with self.assertRaises(ValueError):
                compare_fixtures(self.a,first,self.b,second,as_of_known=self.b.retrieved_at)
