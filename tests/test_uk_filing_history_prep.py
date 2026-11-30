from datetime import datetime,timezone,timedelta
from hashlib import sha256
import json
import unittest
from research.uk_filing_history_prep import (
    FilingRequest,validate_fixture,known_metadata,production_enabled,DOC_PREFIX,
)

NOW = datetime(2026,11,30,tzinfo=timezone.utc)
COMPANY = "00000001"


def row(tx, **kw):
    return dict(transaction_id=tx,category="accounts",type="AA",date="2024-01-01",
                links={"self":f"/company/{COMPANY}/filing-history/{tx}",
                       "document_metadata":DOC_PREFIX+"fixture-"+tx},
                description="private text not retained") | kw


def page(offset,items,**kw):
    return json.dumps(dict(kind="filing-history",total_count=2,items_per_page=1,
                           start_index=offset,items=items)|kw).encode()


class UKFilingHistoryTests(unittest.TestCase):
    def setUp(self):
        self.req=FilingRequest(COMPANY,NOW)
        self.a=page(0,[row("a")])
        self.b=page(1,[row("b",annotations=[{"annotation":"private"}])])

    def parse(self,pages):
        return validate_fixture(self.req,pages)

    def test_complete_pages_lineage_and_minimization(self):
        s=self.parse([self.b,self.a])
        self.assertEqual(s.reported_total,2)
        self.assertEqual(s.returned_count,2)
        self.assertEqual(s.page_digests,(sha256(self.a).hexdigest(),sha256(self.b).hexdigest()))
        self.assertEqual(s.rows[0].document_id,"fixture-a")
        self.assertTrue(s.rows[1].has_annotations)
        self.assertNotIn("private",repr(s))
        self.assertIsNone(s.rows[0].public_at)

    def test_partial_duplicate_and_mixed_pages(self):
        for pages in ([self.a],[self.a,self.a],
                      [self.a,page(1,[row("a")])],
                      [self.a,page(1,[row("b")],total_count=3)],
                      [self.a,page(1,[])],
                      [self.a,page(1,[row("b")],items_per_page=True)]):
            with self.subTest(pages=pages),self.assertRaises(ValueError):
                self.parse(pages)

    def test_unsafe_or_mismatched_links(self):
        for links in ({"self":"/company/00000002/filing-history/b"},
                      {"self":f"/company/{COMPANY}/filing-history/b","document_metadata":"https://example.invalid/document/x"},
                      {"self":f"/company/{COMPANY}/filing-history/b","document_metadata":DOC_PREFIX+"../secret"},
                      {"self":f"/company/{COMPANY}/filing-history/b","document_metadata":DOC_PREFIX+"x?key=secret"}):
            with self.subTest(links=links),self.assertRaises(ValueError):
                self.parse([self.a,page(1,[row("b",links=links)])])

    def test_known_cutoff_and_no_public_claim(self):
        s=self.parse([self.a,self.b])
        self.assertEqual(known_metadata(s,as_of_known=NOW-timedelta(microseconds=1)),())
        self.assertEqual(known_metadata(s,as_of_known=NOW),s.rows)
        self.assertFalse(production_enabled())
        with self.assertRaises(ValueError):
            known_metadata(s,as_of_known=NOW.replace(tzinfo=None))

    def test_unknown_category_not_inferred(self):
        s=self.parse([self.a,page(1,[row("b",category="future-category")])])
        self.assertEqual(s.rows[1].category,"unclassified")

    def test_empty_is_not_universe_coverage(self):
        s=self.parse([page(0,[],total_count=0)])
        self.assertEqual(s.returned_count,0)
        self.assertEqual(s.rows,())

    def test_invalid_fields_and_rights(self):
        for change in ({"date":"2027-01-01"},{"type":""},{"date":"2024-02-30"},
                       {"annotations":"text"},{"transaction_id":123}):
            with self.subTest(change=change),self.assertRaises(ValueError):
                self.parse([self.a,page(1,[row("b",**change)])])
        with self.assertRaises(ValueError):
            FilingRequest(COMPANY,NOW,rights="approved")
        with self.assertRaises(ValueError):
            FilingRequest(123,NOW)

    def test_duplicate_json_and_bounds(self):
        for raw in (self.a.replace(b'"total_count": 2',b'"total_count": 2, "total_count": 2'),
                    b"x"*1000001,b"{}"):
            with self.assertRaises(ValueError):
                self.parse([raw,self.b])
