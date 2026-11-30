import copy
import sqlite3
import unittest
from unittest.mock import patch

from research.relationship_review_bridge import apply, inspect, FORMAT
from research.relationship_evidence_store import historical_snapshot


class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.execute("CREATE TABLE disclosed_graph_nodes(node_id TEXT PRIMARY KEY,kind TEXT,entity_id TEXT,party_id TEXT)")
        self.db.execute("CREATE TABLE entity_issuer_links(entity_id TEXT,cik TEXT)")
        for node,cik in (("a","0000000001"),("b","0000000002")):
            self.db.execute("INSERT INTO disclosed_graph_nodes VALUES (?,'issuer',?,NULL)",(node,node))
            self.db.execute("INSERT INTO entity_issuer_links VALUES (?,?)",(node,cik))
        self.packet={"format":FORMAT,"events":[dict(event_id="one",candidate_id="candidate",
            source=dict(kind="issuer",cik="0000000001",name="Synthetic A"),
            target=dict(kind="issuer",cik="0000000002",name="Synthetic B"),
            kind="supplies",evidence_url="https://example.invalid/filing",evidence_label="Synthetic",
            observed_at="2025-01-01T00:00:00Z",valid_from="2025-01-01T00:00:00Z",
            valid_until="2026-01-01T00:00:00Z",weight=None,decision="confirmed",
            reviewer="Browser",note="Reviewed",reviewed_at="2025-02-01T00:00:00Z")]}
    def approve(self,packet):
        return dict(packet_sha256=inspect(packet)["packet_sha256"],operator="Local analyst",
            events={e["event_id"]:dict(public_at="2025-01-01T00:00:00Z",rights_reference="synthetic",
            source_node="a",target_node="b",polarity="supports",approval_note="Checked") for e in packet["events"]})

    def run_packet(self,packet):
        return apply(self.db,packet,self.approve(packet))

    def test_confirm_revoke_replay(self):
        self.assertEqual(self.run_packet(self.packet)["imported"],1)
        self.assertEqual(self.run_packet(self.packet)["replayed"],1)
        packet=copy.deepcopy(self.packet)
        packet["events"].append(dict(packet["events"][0],event_id="two",decision="revoked",
                                     reviewed_at="2025-03-01T00:00:00Z"))
        self.assertEqual(self.run_packet(packet),dict(imported=1,replayed=1))
        result=historical_snapshot(self.db,public_cutoff="2025-06-01T00:00:00Z",
                    knowledge_cutoff="2035-01-01T00:00:00Z",effective_at="2025-06-01T00:00:00Z")
        self.assertEqual(result[("a","b","supplies")]["status"],"not_established")
        self.assertEqual(result[("a","b","supplies")]["evidence"][0]["decision"],"revoked")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM relationship_review_events").fetchone()[0],2)

    def test_approval_and_atomicity(self):
        approval=self.approve(self.packet)
        with self.assertRaisesRegex(ValueError,"approval_digest_mismatch"):
            apply(self.db,dict(self.packet,events=[dict(self.packet["events"][0],note="changed")]),approval)
        invalid=copy.deepcopy(self.packet)
        invalid["events"].append(dict(invalid["events"][0],event_id="two",decision="revoked",
                                      reviewed_at="2025-01-02T00:00:00Z"))
        with self.assertRaisesRegex(ValueError,"stale_or_ambiguous"):
            self.run_packet(invalid)
        self.assertIsNone(self.db.execute("SELECT name FROM sqlite_master WHERE name='relationship_handoff_audit'").fetchone())
        approval["events"]["one"]["target_node"]="unknown"
        with self.assertRaisesRegex(ValueError,"approved_identity_mismatch"):
            apply(self.db,self.packet,approval)

    def test_reject_does_not_confirm(self):
        self.packet["events"][0]["decision"]="rejected"
        self.run_packet(self.packet)
        result=historical_snapshot(self.db,public_cutoff="2025-06-01T00:00:00Z",
            knowledge_cutoff="2035-01-01T00:00:00Z",effective_at="2025-06-01T00:00:00Z")
        self.assertEqual(result[("a","b","supplies")]["evidence"][0]["decision"],"rejected")
