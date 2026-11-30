"""Synthetic transaction, revocation, receipt privacy and failure tests."""
from datetime import date
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

from research.brain_evidence_delivery import deliver, initialize_audit
from research.knowledge_acquisition import ingest, revoke, open_private_db
from research.knowledge_library import initialize, index_path, full_text_search


@unittest.skipUnless(os.name == "posix", "owner-only POSIX database required")
class EvidenceDeliveryTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        self.root = self.base / "library"
        self.registry = self.base / "registry.csv"
        self.coverage = self.base / "coverage.csv"
        self.registry.write_text("Feature ID,Feature,Priority,Status\nYEL-DEALS-005,WACC,P1,Planned\n")
        self.coverage.write_text("Feature ID,v0.2 feature-specific candidate sources,Scope and gap,Verification\nYEL-DEALS-005,SEC,Inputs,Pending\n")
        self.day = date(2026, 11, 28)
        initialize(self.root, self.registry, self.coverage)

    def put(self, text, revision="1"):
        source = self.root / "extracts" / "fixture.md"
        source.write_text(text, encoding="utf-8")
        row = dict(document_id="fixture", path=source.name, title="Synthetic sample",
                   source_url="https://example.org/research", feature_ids=["YEL-DEALS-005"],
                   sha256=hashlib.sha256(source.read_bytes()).hexdigest(), reviewer="fixture",
                   reviewed_on="2026-11-27", review_until="2026-12-31",
                   rights_evidence="Synthetic only", local_processing=True,
                   origin="local", source_revision=revision)
        manifest = self.root / "manifests" / "fixture.jsonl"
        manifest.write_text(json.dumps(row), encoding="utf-8")
        ingest(manifest, source.parent, index_path(self.root), self.registry, today=self.day)
        p = full_text_search(self.root, "capital", today=self.day)[0]
        return {"passage_id": p["chunk_id"],
                "text_sha256": hashlib.sha256(p["text"].encode("utf-8")).hexdigest()}

    def send(self, refs, **kwargs):
        kwargs.setdefault("feature", "YEL-DEALS-005")
        kwargs.setdefault("today", self.day)
        return deliver(self.root, refs, **kwargs)

    def receipts(self):
        con = open_private_db(index_path(self.root))
        try:
            return con.execute("SELECT * FROM brain_delivery_audit_v1 ORDER BY sequence").fetchall()
        finally:
            con.close()

    def test_explicit_initialization_and_redacted_receipt(self):
        ref = self.put("Capital PRIVATE_MARKER fixture.")
        self.assertEqual(self.send([ref])["outcome"], "unavailable")
        initialize_audit(self.root)
        initialize_audit(self.root)
        result = self.send([ref])
        self.assertEqual(result["outcome"], "delivered")
        self.assertTrue(result["audit_recorded"])
        self.assertFalse(result["publication_authorized"])
        self.assertEqual(result["results"][0]["text"], "Capital PRIVATE_MARKER fixture.")
        rows = self.receipts()
        self.assertEqual(len(rows), 1)
        self.assertIn(result["receipt_id"], rows[0])
        for secret in ("PRIVATE_MARKER", "fixture", "example.org", ref["text_sha256"], ref["passage_id"]):
            self.assertNotIn(secret, json.dumps(rows))

    def test_revocation_supersession_expiry_feature_and_integrity(self):
        initialize_audit(self.root)
        first = self.put("Capital old fixture.")
        second = self.put("Capital new fixture.", revision="2")
        cases = [
            ([first], {}, "ineligible"),
            ([second], {"feature": "YEL-RISK-005"}, "ineligible"),
            ([second], {"today": date(2027, 1, 1)}, "ineligible"),
            ([dict(second, text_sha256="0"*64)], {}, "integrity_mismatch"),
            ([second, first], {}, "ineligible"),
            ([second, second], {}, "invalid_request"),
        ]
        for refs, kwargs, expected in cases:
            with self.subTest(expected=expected):
                result = self.send(refs, **kwargs)
                self.assertEqual(result["outcome"], expected)
                self.assertTrue(result["audit_recorded"])
                self.assertEqual(result["results"], [])
        revoke(index_path(self.root), "fixture", "fixture", "withdrawn", today=self.day)
        self.assertEqual(self.send([second])["outcome"], "ineligible")
        self.assertEqual(len(self.receipts()), len(cases)+1)

    def test_audit_capacity_and_lock_fail_closed(self):
        initialize_audit(self.root)
        ref = self.put("Capital fixture.")
        with patch("research.brain_evidence_delivery.MAX_AUDIT_ROWS", 0):
            self.assertEqual(self.send([ref])["results"], [])
            self.assertEqual(self.send([ref])["outcome"], "unavailable")
        con = open_private_db(index_path(self.root), create=True)
        try:
            con.execute("BEGIN IMMEDIATE")
            result = self.send([ref])
            self.assertEqual(result["outcome"], "unavailable")
            self.assertFalse(result["audit_recorded"])
            self.assertEqual(result["results"], [])
        finally:
            con.close()
        self.assertEqual(self.receipts(), [])

    def test_append_only_and_failed_insert(self):
        initialize_audit(self.root)
        ref = self.put("Capital fixture.")
        self.assertEqual(self.send([ref])["outcome"], "delivered")
        con = open_private_db(index_path(self.root), create=True)
        try:
            for sql in ("DELETE FROM brain_delivery_audit_v1",
                        "UPDATE brain_delivery_audit_v1 SET outcome='ineligible'"):
                with self.assertRaises(sqlite3.IntegrityError):
                    con.execute(sql)
                con.rollback()
            con.execute("""CREATE TRIGGER fail_delivery BEFORE INSERT ON brain_delivery_audit_v1
                            BEGIN SELECT RAISE(ABORT,'synthetic failure'); END""")
            con.commit()
        finally:
            con.close()
        result = self.send([ref])
        self.assertEqual(result["outcome"], "unavailable")
        self.assertFalse(result["audit_recorded"])
        self.assertEqual(result["results"], [])
        self.assertEqual(len(self.receipts()), 1)
