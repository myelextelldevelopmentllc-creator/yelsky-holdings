import unittest
from research.exhibit21_preparation import prepare


class ExhibitTests(unittest.TestCase):
    def setUp(self):
        url="https://www.sec.gov/Archives/edgar/data/1/000000000125000001/ex21.htm"
        self.args=dict(issuer_node="a",issuer_cik="0000000001",url=url,
            public_at="2025-02-01T00:00:00Z",as_of_date="2024-12-31",rights_reference="synthetic",
            permission=dict(url=url,rights_reference="synthetic",local_analysis_permitted=True,
                            derived_metadata_permitted=True,exhibit_scope_reviewed=True),rows=[])
    def row(self,loc,node="b",jurisdiction="Synthetic jurisdiction"):
        return dict(locator=loc,node_id=node,identity_review_reference="synthetic" if node else None,
                    jurisdiction=jurisdiction)

    def test_listings_point_only_and_deduplicated(self):
        rows=[self.row("row 1"),self.row("row 2"),self.row("row 3",None)]
        result=prepare(**dict(self.args,rows=rows))
        self.assertEqual(result["observed_candidate_count"],1)
        c=result["candidates"][0]
        self.assertEqual(c["scope"],"subsidiary_listing")
        self.assertEqual(c["locators"],["row 1","row 2"])
        self.assertIsNone(c["percent"])
        self.assertIsNone(c["directness"])
        self.assertIsNone(c["effective_from"])
        self.assertEqual(c["review_status"],"pending")
        self.assertEqual(result["pending"][0]["status"],"pending_identity")
        self.assertIsNone(result["complete_group"])
        self.assertEqual(result["provenance_mode"],"manual_structured_unverified_bytes")
        self.assertIsNone(result["document_sha256"])
        self.assertEqual(c["provenance_mode"],"manual_structured_unverified_bytes")
        self.assertEqual(result,prepare(**dict(self.args,rows=list(reversed(rows)))))

    def test_conflict_and_permission(self):
        result=prepare(**dict(self.args,rows=[self.row("row 1"),self.row("row 2",jurisdiction="Other")]))
        self.assertEqual(result["candidates"],[])
        self.assertEqual(len(result["pending"]),2)
        with self.assertRaisesRegex(ValueError,"filing_issuer_mismatch"):
            prepare(**dict(self.args,issuer_cik="0000000002"))
        with self.assertRaisesRegex(ValueError,"explicit_exhibit_permission_required"):
            prepare(**dict(self.args,permission=dict(self.args["permission"],exhibit_scope_reviewed=False)))
        with self.assertRaisesRegex(ValueError,"self_subsidiary"):
            prepare(**dict(self.args,rows=[self.row("row 1","a")]))


    def test_manual_source_url_raw_whitespace_and_controls(self):
        url=self.args["url"]
        for bad in (url.replace("sec.gov","sec.\ngov"),url.replace("sec.gov","sec.\tgov"),
                    "\x00"+url," "+url,url+"\x7f"):
            with self.subTest(url=bad),self.assertRaisesRegex(ValueError,"invalid_sec_archive_url"):
                prepare(**dict(self.args,url=bad,permission=dict(self.args["permission"],url=bad)))
        self.assertEqual(prepare(**self.args)["candidates"],[])
