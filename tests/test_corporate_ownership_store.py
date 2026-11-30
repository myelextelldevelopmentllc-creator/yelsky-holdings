import sqlite3
import unittest
from unittest.mock import patch
from decimal import Decimal

from research.corporate_ownership_store import migrate,append_record,append_review,historical_claims,historical_events

P="2025-01-01T00:00:00Z"
K="2025-02-01T00:00:00.000000+00:00"
R="2025-03-01T00:00:00.000000+00:00"
V="2025-04-01T00:00:00.000000+00:00"


class TypedStoreTests(unittest.TestCase):
    def setUp(self):
        self.db=sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.execute("CREATE TABLE disclosed_graph_nodes(node_id TEXT PRIMARY KEY)")
        self.db.executemany("INSERT INTO disclosed_graph_nodes VALUES (?)",[("a",),("b",)])
        migrate(self.db)
        migrate(self.db)

    def record(self,**kwargs):
        args=dict(evidence_id="e",source="a",target="b",url="https://example.invalid/filing",
            label="Synthetic",public_at=P,identity_review_reference="identity",rights_reference="rights",
            scope="direct_equity",basis="ordinary equity",percent=Decimal("40.0"),
            effective_from=P,effective_until="2026-01-01T00:00:00Z")
        args.update(kwargs)
        with patch("research.corporate_ownership_store._now",return_value=K):
            return append_record(self.db,**args)

    def review(self,record,decision="confirmed",when=R,event_id="r"):
        with patch("research.corporate_ownership_store._now",return_value=when):
            return append_review(self.db,event_id=event_id,review_id=record.review_id,
                                 decision=decision,reviewer="Operator",note="Synthetic")

    def snapshot(self,cutoff):
        return historical_claims(self.db,public_cutoff=V,knowledge_cutoff=cutoff,effective_at=R)

    def test_receipt_replay_revocation_and_isolation(self):
        c=self.record()
        self.assertEqual(c.evidence.known_at,K)
        self.assertEqual(c.review_id,self.record().review_id)
        self.assertEqual(self.snapshot(P),{})
        self.assertEqual(self.snapshot(K)[c.key]["status"],"not_established")
        self.review(c)
        self.assertEqual(self.snapshot(R)[c.key]["percent"],Decimal("40"))
        self.review(c,"revoked",V,"v")
        self.assertEqual(self.snapshot(V)[c.key]["status"],"not_established")
        self.assertEqual(self.snapshot(R)[c.key]["status"],"confirmed")
        self.assertIsNone(self.db.execute("SELECT name FROM sqlite_master WHERE name='relationship_evidence_records'").fetchone())

    def test_conflict_and_missing_nodes_and_mutation(self):
        c=self.record()
        with self.assertRaisesRegex(ValueError,"conflicting_immutable_id"):
            self.record(percent="50")
        with self.assertRaisesRegex(ValueError,"existing_disclosed_nodes_required"):
            self.record(evidence_id="missing",target="x")
        with self.assertRaisesRegex(ValueError,"revocation_requires_confirmation"):
            self.review(c,"revoked")
        self.review(c)
        for sql in ("UPDATE corporate_typed_records SET payload='bad'",
                    "DELETE FROM corporate_typed_reviews",
                    "INSERT OR REPLACE INTO corporate_typed_reviews SELECT 'other',review_id,known_at,payload FROM corporate_typed_reviews",
                    "INSERT OR REPLACE INTO corporate_typed_records SELECT 'other',review_id,record_type,source_node,target_node,known_at,payload FROM corporate_typed_records"):
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute(sql)

    def test_events_separate_and_exact_binding(self):
        e=self.record(scope=None,basis=None,percent=None,effective_from=None,effective_until=None,
                      event_type="acquisition",event_date="2024-12-31")
        self.review(e)
        self.assertEqual(self.snapshot(R),{})
        self.assertEqual(historical_events(self.db,public_cutoff=V,knowledge_cutoff=R,through_date="2025-01-01")[0]["status"],"confirmed")
