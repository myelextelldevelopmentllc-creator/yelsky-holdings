"""Offline OpenFIGI candidate and review workflow regressions."""
import hashlib
import json
import sqlite3
import unittest

from research.openfigi_pilot import (
    apply_review_ledger, normalize, persist_snapshot, resolve_confirmed,
)


class OpenFigiPilotTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        self.addCleanup(self.db.close)
        self.requests = [
            {"idType": "TICKER", "idValue": "ABC", "exchCode": "US"},
            {"idType": "ID_ISIN", "idValue": "US0000000001"},
        ]
        self.response = [
            {"data": [
                {"figi": "BBG000000001", "ticker": "ABC", "name": "Private desc",
                 "compositeFIGI": "BBG000000002", "shareClassFIGI": "BBG000000003"},
                {"figi": "BBG000000004", "ticker": "ABC", "name": "Other listing"},
            ]},
            {"warning": "No identifier found."},
        ]
        self.response_bytes = json.dumps(self.response, separators=(",", ":")).encode()
        self.request_bytes = json.dumps(self.requests, separators=(",", ":")).encode()
        self.snapshot = normalize(self.requests, self.response,
                                  retrieved_at="2026-11-28T12:00:00Z",
                                  response_bytes=self.response_bytes,
                                  request_bytes=self.request_bytes)

    def test_normalization_preserves_order_and_only_keeps_figis(self):
        self.assertEqual([job["id_value"] for job in self.snapshot["jobs"]], ["ABC", "US0000000001"])
        self.assertEqual([c["figi"] for c in self.snapshot["jobs"][0]["candidates"]],
                         ["BBG000000001", "BBG000000004"])
        self.assertEqual(self.snapshot["jobs"][1]["outcome"], "warning")
        serialized = json.dumps(self.snapshot)
        self.assertNotIn("Private desc", serialized)
        self.assertNotIn("Other listing", serialized)

    def test_rejects_misaligned_requests_and_invalid_figi(self):
        with self.assertRaisesRegex(ValueError, "response_order_or_count_mismatch"):
            normalize(self.requests, self.response[:1], retrieved_at="2026-11-28T12:00:00Z",
                      response_bytes=self.response_bytes, request_bytes=self.request_bytes)
        bad = [{"data": [{"figi": "not-a-figi"}]}, {"warning": "No identifier found."}]
        with self.assertRaisesRegex(ValueError, "invalid_figi"):
            normalize(self.requests, bad, retrieved_at="2026-11-28T12:00:00Z",
                      response_bytes=json.dumps(bad).encode(), request_bytes=self.request_bytes)

    def test_confirmation_import_is_explicit_and_resolution_keeps_ambiguity(self):
        self.assertEqual(persist_snapshot(self.db, self.snapshot), 2)
        self.assertEqual(persist_snapshot(self.db, self.snapshot), 0)
        candidates = self.snapshot["jobs"][0]["candidates"]
        result = apply_review_ledger(self.db, {
            "format": "yelsky-openfigi-review-v1",
            "snapshot_id": self.snapshot["snapshot_id"],
            "reviewed_at": "2026-11-28T13:00:00-05:00",
            "decisions": [
                {"candidate_id": candidates[0]["candidate_id"], "decision": "confirmed",
                 "reviewer": "analyst", "note": "Confirmed against the retained venue listing.",
                 "evidence_url": "https://www.nasdaq.com/market-activity/stocks/abc", "attested": True},
                {"candidate_id": candidates[1]["candidate_id"], "decision": "confirmed",
                 "reviewer": "analyst", "note": "Second venue candidate retained for review.",
                 "evidence_url": "https://www.nyse.com/quote/XNYS:ABC", "attested": True},
            ],
        })
        self.assertEqual(result, {"confirmed": 2, "rejected": 0})
        matches = resolve_confirmed(self.db, "ticker", "ABC", scope="US")
        self.assertEqual([row["figi"] for row in matches], ["BBG000000001", "BBG000000004"])
        self.assertEqual(matches[0]["evidence_url"], "https://www.nasdaq.com/market-activity/stocks/abc")
        self.assertIsNone(self.db.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='entity_issuer_links'"
        ).fetchone())

    def test_unreviewed_and_rejected_candidates_do_not_resolve(self):
        persist_snapshot(self.db, self.snapshot)
        rejected = self.snapshot["jobs"][0]["candidates"][1]["candidate_id"]
        apply_review_ledger(self.db, {
            "format": "yelsky-openfigi-review-v1",
            "snapshot_id": self.snapshot["snapshot_id"],
            "reviewed_at": "2026-11-28T13:00:00Z",
            "decisions": [{"candidate_id": rejected, "decision": "rejected",
                           "reviewer": "analyst", "note": "Venue evidence contradicts this candidate.",
                           "evidence_url": "https://www.sec.gov/edgar/search/", "attested": True}],
        })
        self.assertEqual(resolve_confirmed(self.db, "TICKER", "ABC"), [])

    def test_review_requires_https_evidence_and_rejects_bad_url_atomically(self):
        persist_snapshot(self.db, self.snapshot)
        candidate_id = self.snapshot["jobs"][0]["candidates"][0]["candidate_id"]
        ledger = {
            "format": "yelsky-openfigi-review-v1",
            "snapshot_id": self.snapshot["snapshot_id"],
            "reviewed_at": "2026-11-28T13:00:00Z",
            "decisions": [{"candidate_id": candidate_id, "decision": "confirmed",
                           "reviewer": "analyst", "note": "Confirmed with primary venue evidence.",
                           "evidence_url": "http://example.com/security/abc", "attested": True}],
        }
        with self.assertRaisesRegex(ValueError, "evidence_url_invalid"):
            apply_review_ledger(self.db, ledger)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM openfigi_mapping_reviews").fetchone()[0], 0)
        ledger["decisions"][0]["evidence_url"] = "https://example.com/security/abc"
        ledger["decisions"][0]["attested"] = False
        with self.assertRaisesRegex(ValueError, "review_attestation_required"):
            apply_review_ledger(self.db, ledger)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM openfigi_mapping_reviews").fetchone()[0], 0)

    def test_snapshot_id_is_integrity_checked_before_persistence(self):
        invalid = dict(self.snapshot)
        invalid["snapshot_id"] = hashlib.sha256(b"forged").hexdigest()
        with self.assertRaisesRegex(ValueError, "invalid_candidate_snapshot"):
            persist_snapshot(self.db, invalid)
        self.assertEqual(self.db.execute("SELECT name FROM sqlite_master WHERE name='openfigi_mapping_jobs'").fetchall(), [])


if __name__ == "__main__":
    unittest.main()
