import sqlite3
import unittest
from unittest.mock import patch

from research.relationship_evidence_store import migrate, append_evidence, append_review, historical_snapshot

PUBLIC = "2025-01-01T00:00:00Z"
KNOWN = "2025-02-01T00:00:00.000000+00:00"
REVIEWED = "2025-03-01T00:00:00.000000+00:00"
REVOKED = "2025-04-01T00:00:00.000000+00:00"
END = "2026-01-01T00:00:00Z"


class EvidenceStoreTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.execute("CREATE TABLE disclosed_graph_nodes(node_id TEXT PRIMARY KEY)")
        self.db.executemany("INSERT INTO disclosed_graph_nodes VALUES (?)", [("supplier",), ("buyer",)])
        migrate(self.db)
        migrate(self.db)

    def evidence(self, **overrides):
        args = dict(evidence_id="e", source="supplier", target="buyer", kind="supplies",
                    url="https://example.invalid/filing", label="Synthetic disclosure",
                    public_at=PUBLIC, rights_reference="synthetic fixture",
                    effective_from=PUBLIC, effective_until=END)
        args.update(overrides)
        with patch("research.relationship_evidence_store._now", return_value=KNOWN):
            return append_evidence(self.db, **args)

    def review(self, decision="confirmed", event_id="r", when=REVIEWED):
        with patch("research.relationship_evidence_store._now", return_value=when):
            return append_review(self.db, event_id=event_id, evidence_id="e",
                                 decision=decision, reviewer="Analyst", note="Synthetic review")

    def view(self, cutoff):
        return historical_snapshot(self.db, public_cutoff=REVOKED, knowledge_cutoff=cutoff,
                                   effective_at=REVIEWED)

    def test_receipt_review_and_revocation_history(self):
        record = self.evidence()
        self.assertEqual(record.known_at, KNOWN)
        self.assertEqual(self.view(PUBLIC), {})
        self.assertEqual(self.view(KNOWN)[record.key]["evidence"][0]["decision"], "pending")
        self.review()
        self.review("revoked", "v", REVOKED)
        self.assertEqual(self.view(REVIEWED)[record.key]["status"], "confirmed")
        self.assertEqual(self.view(REVOKED)[record.key]["status"], "not_established")
        self.assertEqual(self.view(REVOKED)[record.key]["evidence"][0]["decision"], "revoked")

    def test_exact_replay_and_conflict(self):
        self.assertEqual(self.evidence(), self.evidence())
        with self.assertRaisesRegex(ValueError, "conflicting_immutable_id"):
            self.evidence(label="different")
        self.assertEqual(self.review(), self.review(when=REVOKED))
        with self.assertRaisesRegex(ValueError, "conflicting_immutable_id"):
            self.review("rejected", when=REVOKED)

    def test_missing_identity_rights_and_review_order(self):
        with self.assertRaisesRegex(ValueError, "existing_disclosed_nodes_required"):
            self.evidence(target="missing")
        with self.assertRaises(ValueError):
            self.evidence(rights_reference="")
        with self.assertRaisesRegex(ValueError, "review_without_prior_evidence"):
            self.review()
        self.evidence()
        with self.assertRaisesRegex(ValueError, "revocation_requires_confirmation"):
            self.review("revoked")
        self.review()
        with self.assertRaisesRegex(ValueError, "nonmonotonic_review_receipt"):
            self.review("rejected", "another", KNOWN)

    def test_mutations_blocked_and_transaction_preserved(self):
        self.db.commit()
        self.db.execute("BEGIN")
        self.evidence()
        self.review()
        for sql in (
            "UPDATE relationship_evidence_records SET rights_reference='changed'",
            "DELETE FROM relationship_review_events",
            "INSERT OR REPLACE INTO relationship_evidence_records SELECT * FROM relationship_evidence_records",
            "INSERT OR REPLACE INTO relationship_review_events SELECT * FROM relationship_review_events",
            "INSERT OR REPLACE INTO relationship_review_events SELECT 'different',evidence_id,known_at,payload FROM relationship_review_events",
        ):
            with self.assertRaises(sqlite3.IntegrityError):
                self.db.execute(sql)
        self.db.rollback()
        self.assertEqual(self.view(REVIEWED), {})
