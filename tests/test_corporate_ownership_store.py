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

    def test_record_envelope_mismatch_before_cutoff_and_retry(self):
        import json
        from dataclasses import asdict
        from research.corporate_ownership_store import _json
        from research.corporate_ownership import OwnershipClaim
        from research.relationship_evidence import Evidence
        c=self.record()
        for column,value in (("evidence_id","wrong"),("source_node","b"),("target_node","a"),
                             ("known_at","2999-01-01T00:00:00.000000+00:00")):
            with self.subTest(column=column):
                # A fresh immutable insert with a different valid payload and corrupt envelope.
                e=Evidence(**dict(asdict(c.evidence),evidence_id="second"))
                other=OwnershipClaim(e,c.scope,c.identity_review_reference,c.rights_reference,c.basis,c.percent)
                fields=dict(evidence_id="second",review_id=other.review_id,record_type="claim",
                            source_node="a",target_node="b",known_at=K,payload=_json(asdict(other)))
                fields[column]=value
                if column=="source_node": fields["target_node"]="a"
                if column=="target_node": fields["source_node"]="b"
                self.db.execute("SAVEPOINT corrupt")
                try:
                    self.db.execute("INSERT INTO corporate_typed_records VALUES (?,?,?,?,?,?,?)",tuple(fields.values()))
                    with self.assertRaisesRegex(ValueError,"typed_record_envelope_mismatch"):
                        self.snapshot(P)
                    with self.assertRaisesRegex(ValueError,"typed_record_envelope_mismatch"):
                        self.record()
                finally:
                    self.db.execute("ROLLBACK TO corrupt")
                    self.db.execute("RELEASE corrupt")

    def test_review_envelope_cross_claim_and_receipt_mismatch(self):
        from dataclasses import asdict
        from research.corporate_ownership_store import _json
        from research.relationship_evidence import Review
        a=self.record()
        b=self.record(evidence_id="b")
        for eid,rid,known,payload_event in (
                ("r",a.review_id,R,Review("r",b.review_id,R,"confirmed","Operator","Synthetic")),
                ("wrong",a.review_id,R,Review("r",a.review_id,R,"confirmed","Operator","Synthetic")),
                ("r",a.review_id,V,Review("r",a.review_id,R,"confirmed","Operator","Synthetic"))):
            self.db.execute("SAVEPOINT corrupt")
            try:
                self.db.execute("INSERT INTO corporate_typed_reviews VALUES (?,?,?,?)",
                                (eid,rid,known,_json(asdict(payload_event))))
                with self.assertRaisesRegex(ValueError,"typed_review_envelope_mismatch"):
                    self.snapshot(P)
                with self.assertRaisesRegex(ValueError,"typed_review_envelope_mismatch"):
                    self.review(a)
            finally:
                self.db.execute("ROLLBACK TO corrupt")
                self.db.execute("RELEASE corrupt")
        self.review(b,when=V)
        self.assertEqual(self.snapshot(R)[b.key]["status"],"not_established")
        self.assertEqual(self.snapshot(V)[b.key]["status"],"confirmed")

    def test_review_missing_parent_is_rejected_even_if_sql_fk_disabled(self):
        from dataclasses import asdict
        from research.corporate_ownership_store import _json
        from research.relationship_evidence import Review
        self.record()
        event=Review("orphan","nonexistent",R,"confirmed","Operator","Synthetic")
        self.db.execute("INSERT INTO corporate_typed_reviews VALUES (?,?,?,?)",
                        (event.event_id,event.evidence_id,event.known_at,_json(asdict(event))))
        with self.assertRaisesRegex(ValueError,"review_without_prior_evidence"):
            self.snapshot(P)

    def test_review_cannot_cross_record_types(self):
        from dataclasses import asdict
        from research.corporate_ownership_store import _json, historical_events
        from research.relationship_evidence import Review
        claim=self.record()
        event=self.record(evidence_id="event",scope=None,basis=None,percent=None,
                          effective_from=None,effective_until=None,event_type="acquisition",
                          event_date="2024-12-31")
        bad=Review("r",event.review_id,R,"confirmed","Operator","Synthetic")
        self.db.execute("INSERT INTO corporate_typed_reviews VALUES (?,?,?,?)",
                        ("r",claim.review_id,R,_json(asdict(bad))))
        with self.assertRaisesRegex(ValueError,"typed_review_envelope_mismatch"):
            self.snapshot(V)
        with self.assertRaisesRegex(ValueError,"typed_review_envelope_mismatch"):
            historical_events(self.db,public_cutoff=V,knowledge_cutoff=V,through_date="2025-01-01")

    def test_record_wrong_fingerprint_rejected(self):
        from dataclasses import asdict
        from research.corporate_ownership_store import _json
        from research.corporate_ownership import OwnershipClaim
        from research.relationship_evidence import Evidence
        c=self.record()
        e=Evidence(**dict(asdict(c.evidence),evidence_id="second"))
        other=OwnershipClaim(e,c.scope,c.identity_review_reference,c.rights_reference,c.basis,c.percent)
        self.db.execute("INSERT INTO corporate_typed_records VALUES (?,?,?,?,?,?,?)",
                        ("second","wrong","claim","a","b",K,_json(asdict(other))))
        with self.assertRaisesRegex(ValueError,"typed_record_envelope_mismatch"):
            self.snapshot(V)
