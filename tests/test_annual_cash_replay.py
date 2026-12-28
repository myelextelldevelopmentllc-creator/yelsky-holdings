"""Replay evidence from the real report writer, with isolated adverse controls."""
import csv
import hashlib
import json
import unittest

from scripts.audits.annual_cash_replay import replay, compare_period


class AnnualCashReplayTests(unittest.TestCase):
    def setUp(self):
        from test_issuer_evidence import IssuerEvidenceTests
        case = IssuerEvidenceTests()
        case.setUp()
        self.addCleanup(case.doCleanups)
        self.source = case
        self.root = case.site
        self.chunk = case.chunk
        self.history = case.history
        self.current = json.loads(case.history.read_bytes())['history'][0]
        self.cik = '0000320193'
        self.day = '2026-11-17'

    def check(self, item):
        return compare_period(item, self.cik, self.day)

    def test_generated_report_is_unchanged(self):
        def hashes():
            return {p: hashlib.sha256(p.read_bytes()).hexdigest()
                    for p in self.root.rglob('*') if p.is_file()}
        before = hashes()
        result = replay(self.root)
        self.assertEqual(result['rebuild_required_periods'], 0)
        self.assertGreater(result['periods'], 0)
        self.assertEqual(result['current_exports'], [])
        self.assertEqual(hashes(), before)

    def test_same_source_without_duration_is_unproved(self):
        p = self.current
        self.assertEqual(self.check(p), 'supported')
        p.pop('period_starts', None)
        for proof in p['evidence'].values():
            proof.pop('start', None)
        self.assertEqual(self.check(p), 'missing_duration')

    def test_mixed_receipts_and_negative_payment_are_different_reasons(self):
        p = self.current
        p['evidence']['capex']['accession'] = '0000320193-26-000909'
        self.assertEqual(self.check(p), 'different_receipts')
        values = p['values']
        values['capex'] = -5
        values['free_cash_flow'] = values['operating_cash'] + 5
        p['evidence']['capex']['value'] = -5
        self.assertEqual(self.check(p), 'negative_payment')
        values['free_cash_flow'] = None
        self.assertEqual(self.check(p), 'withheld')

    def test_ineligible_filing_cannot_be_repaired_by_hiding_result(self):
        self.current['evidence']['capex']['filed'] = self.day
        self.current['values']['free_cash_flow'] = None
        with self.assertRaises(ValueError):
            self.check(self.current)

    def test_malformed_receipts_and_amounts_are_rejected(self):
        for field, bad in [('unit', 'EUR'), ('accession', '0000000000-26-000001'),
                           ('cik', '0000789019'), ('value', True)]:
            with self.subTest(field=field):
                item = json.loads(json.dumps(self.current))
                item['evidence']['capex'][field] = bad
                with self.assertRaises(ValueError):
                    self.check(item)
        self.current['values']['free_cash_flow'] += 1
        with self.assertRaises(ValueError):
            self.check(self.current)

    def test_incorrect_export_and_split_snapshot_are_rejected(self):
        path = self.root / 'index.csv'
        original = path.read_bytes()
        with path.open() as stream:
            rows = list(csv.DictReader(stream))
        rows[0]['free_cash_flow_usd'] = '99'
        with path.open('w', newline='') as stream:
            writer = csv.DictWriter(stream, fieldnames=rows[0])
            writer.writeheader()
            writer.writerows(rows)
        with self.assertRaisesRegex(ValueError, 'CSV'):
            replay(self.root)
        path.write_bytes(original)
        packet = json.loads(self.history.read_bytes())
        packet['snapshot_id'] = 'f' * 64
        self.history.write_text(json.dumps(packet))
        with self.assertRaisesRegex(ValueError, 'snapshot'):
            replay(self.root)


    def test_export_with_source_negative_payment_is_held_by_real_writer(self):
        self.source.db.execute("UPDATE financial_facts SET value_json='-6' WHERE tag=? AND end_date=?",
                               ("PaymentsToAcquirePropertyPlantAndEquipment", "2026-09-30"))
        result = replay(self.source.build("2026-11-18"))
        self.assertEqual(result["outcomes"]["withheld"], 1)
        self.assertEqual(result["current_exports"], [])
        self.assertEqual(result["rebuild_required_periods"], 0)

    def test_archived_export_is_flagged_if_legacy_fiscal_dates_are_absent(self):
        chunk = json.loads(self.chunk.read_bytes())
        packet = json.loads(self.history.read_bytes())
        for record in chunk["rows"] + packet["history"]:
            record.pop("period_starts", None)
            for proof in record["evidence"].values():
                proof.pop("start", None)
        self.chunk.write_text(json.dumps(chunk))
        self.history.write_text(json.dumps(packet))
        result = replay(self.root)
        self.assertGreater(result["outcomes"]["missing_duration"], 0)
        self.assertEqual(result["current_exports"][0]["reason"], "missing_duration")
        self.assertNotIn("value", result["current_exports"][0])

    def test_wrong_archive_and_unsafe_history_path_fail_closed(self):
        packet = json.loads(self.chunk.read_bytes())
        packet["rows"][0]["history_path"] = "../untrusted.json"
        self.chunk.write_text(json.dumps(packet))
        with self.assertRaisesRegex(ValueError, "annual file"):
            replay(self.root)
