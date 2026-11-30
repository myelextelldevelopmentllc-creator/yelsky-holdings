import copy
import sqlite3
import unittest

from research.relationship_candidate_extraction import extract
from research.relationship_extracted_review import prepare_queue,apply_reviewed_queue
from research.relationship_review_bridge import FORMAT, inspect


class ExtractedReviewTests(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.execute("CREATE TABLE disclosed_graph_nodes(node_id TEXT PRIMARY KEY,kind TEXT,entity_id TEXT,party_id TEXT,name TEXT)")
        self.db.execute("CREATE TABLE entity_issuer_links(entity_id TEXT,cik TEXT)")
        for node,cik,name in (("a","0000000001","Alpha"),("b","0000000002","Beta")):
            self.db.execute("INSERT INTO disclosed_graph_nodes VALUES (?,'issuer',?,NULL,?)",(node,node,name))
            self.db.execute("INSERT INTO entity_issuer_links VALUES (?,?)",(node,cik))
        url="https://www.sec.gov/Archives/edgar/data/1/000000000125000001/test.htm"
        self.results=[extract("Alpha supplies Beta.",metadata=dict(passage_id="p",issuer="a",url=url,
            locator="Item 1",public_at="2025-01-01T00:00:00Z"),permission=dict(url=url,locator="Item 1",
            rights_reference="synthetic",local_analysis_permitted=True,derived_metadata_permitted=True,
            complete_context_reviewed=True),aliases=[dict(alias="Alpha",node_id="a",review_reference="a-review"),
            dict(alias="Beta",node_id="b",review_reference="b-review")])]
    def test_prepare_no_write_and_strict_apply(self):
        queue=prepare_queue(self.db,self.results)
        row=queue["candidates"][0]
        self.assertIsNone(self.db.execute("SELECT name FROM sqlite_master WHERE name='relationship_evidence_records'").fetchone())
        self.assertTrue(row["candidate_id"].startswith("extracted-v2:"))
        event=dict(row,event_id="e",decision="confirmed",reviewer="Browser",note="Checked",
                   reviewed_at="2025-02-01T00:00:00Z")
        packet=dict(format=FORMAT,events=[event])
        approval=dict(packet_sha256=inspect(packet)["packet_sha256"],operator="Operator",
                      events={"e":dict(public_at=row["observed_at"],rights_reference="synthetic",
                                      source_node="a",target_node="b",polarity="supports",approval_note="Checked")})
        changed=copy.deepcopy(packet)
        changed["events"][0]["evidence_label"]="changed"
        with self.assertRaisesRegex(ValueError,"handoff_not_bound"):
            apply_reviewed_queue(self.db,self.results,changed,approval)
        from research.relationship_review_bridge import apply
        from research.disclosed_relationships import import_review_ledger
        with self.assertRaisesRegex(ValueError,"extracted_candidate_requires_private_adapter"):
            apply(self.db,packet,approval)
        with self.assertRaisesRegex(ValueError,"extracted_candidate_requires_private_adapter"):
            import_review_ledger(self.db,dict(format="yelsky-disclosed-relationships-v1",decisions=[event]))
        self.assertEqual(apply_reviewed_queue(self.db,self.results,packet,approval)["imported"],1)
        self.assertEqual(apply_reviewed_queue(self.db,self.results,packet,approval)["replayed"],1)
    def test_missing_identity_and_issuer_mismatch(self):
        self.db.execute("UPDATE entity_issuer_links SET cik='0000000003' WHERE entity_id='a'")
        with self.assertRaisesRegex(ValueError,"filing_issuer_mismatch"):
            prepare_queue(self.db,self.results)
