"""Analyst-confirmed, filing-cited graph import; all test names are synthetic."""
from pathlib import Path
import tempfile
import unittest

from research.database import connect
from research.disclosed_relationships import export_ledger, import_review_ledger, neighbors


NOW = '2026-11-28T12:00:00+00:00'


def ledger():
    issuer = {'kind':'issuer','cik':'0001811210','name':'Synthetic Parent, Inc.'}
    sub = {'kind':'legal_entity','legal_name':'Synthetic Operating Co.','jurisdiction':'US-DE',
           'identity_evidence_url':'https://www.sec.gov/Archives/example/subsidiaries.htm'}
    supplier = {'kind':'legal_entity','legal_name':'Synthetic Battery Supplier, Inc.','jurisdiction':'US-DE'}
    return {'format':'yelsky-disclosed-relationships-v1','decisions':[
        {'source':issuer,'target':sub,'kind':'owns',
         'evidence_url':'https://www.sec.gov/Archives/example/subsidiaries.htm',
         'evidence_label':'Synthetic Exhibit 21 subsidiary list','observed_at':'2026-02-01T00:00:00Z',
         'valid_from':'2025-12-31T00:00:00+00:00','reviewer':'Analyst',
         'note':'Compared the exact subsidiary name with the cited filing.',
         'reviewed_at':NOW,'decision':'confirmed'},
        {'source':supplier,'target':sub,'kind':'supplies',
         'evidence_url':'https://www.sec.gov/Archives/example/supply-agreement.htm',
         'evidence_label':'Synthetic signed supply agreement','observed_at':'2024-11-07T00:00:00Z',
         'valid_from':'2024-10-01T00:00:00+00:00','valid_until':'2027-01-01T00:00:00+00:00',
         'reviewer':'Analyst','note':'Agreement names seller, buyer, and battery-cell goods.',
         'reviewed_at':NOW,'decision':'confirmed'}]}


class DisclosedRelationshipTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.db = connect(Path(self.temp.name) / 'research.sqlite3')
        self.addCleanup(self.db.close)
        self.db.execute('INSERT INTO issuers VALUES (?,?,?,?,?)',
                        ('0001811210','Synthetic Parent, Inc.',None,None,NOW))

    def test_imports_reviewed_nodes_and_edges_and_obeys_date_cutoffs(self):
        result = import_review_ledger(self.db, ledger())
        self.assertEqual(result['confirmed'], 2)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM disclosed_relationship_edges').fetchone()[0], 2)
        issuer = self.db.execute('SELECT entity_id FROM entity_issuer_links WHERE cik=?',
                                 ('0001811210',)).fetchone()[0]
        own = neighbors(self.db, issuer, as_of='2026-01-01T00:00:00Z')
        self.assertEqual(own, [])  # disclosure is not yet observed by this cutoff
        own = neighbors(self.db, issuer, as_of='2026-11-28T12:00:00Z')
        self.assertEqual([(e['kind'],e['target_name']) for e in own], [('owns','Synthetic Operating Co.')])
        sub = own[0]['target_node']
        suppliers = neighbors(self.db, sub, as_of='2026-11-28T12:00:00Z', direction='in', kind='supplies')
        self.assertEqual(suppliers[0]['source_name'], 'Synthetic Battery Supplier, Inc.')
        self.assertEqual(len(neighbors(self.db, sub, as_of='2026-12-31T12:00:00Z', direction='in', kind='supplies')), 1)
        self.assertEqual(neighbors(self.db, sub, as_of='2027-01-01T00:00:00Z', direction='in', kind='supplies'), [])
        self.assertEqual(import_review_ledger(self.db, ledger())['confirmed'], 2)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM disclosed_relationship_edges').fetchone()[0], 2)

    def test_customer_candidate_file_requires_review_before_import(self):
        import json
        from research.disclosed_relationships import migrate
        fixture_path = (Path(__file__).resolve().parents[1] / 'docs' / 'blueprint' /
                        'examples' / 'cummins-customer-candidates.json')
        pending = json.loads(fixture_path.read_text(encoding='utf-8'))
        self.assertNotIn('decisions', pending)
        candidate = pending['candidates'][0]
        self.assertEqual(candidate['kind'], 'supplies')
        self.assertEqual(candidate['source']['kind'], 'issuer')
        self.assertEqual(candidate['target']['kind'], 'issuer')
        self.assertNotIn('decision', candidate)
        self.assertIsNone(candidate['weight'])
        migrate(self.db)
        with self.assertRaisesRegex(ValueError, 'invalid_relationship_decisions'):
            import_review_ledger(self.db, pending)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM disclosed_relationship_edges').fetchone()[0], 0)

    def test_customer_direction_and_unknown_weight_for_two_reviewed_issuers(self):
        customer_cik = '0000000002'
        self.db.execute('INSERT INTO issuers VALUES (?,?,?,?,?)',
                        (customer_cik, 'Synthetic Customer Inc.', None, None, NOW))
        edge = dict(ledger()['decisions'][0], kind='supplies',
                    target={'kind':'issuer','cik':customer_cik,'name':'Synthetic Customer Inc.'},
                    evidence_url='https://example.invalid/synthetic-customer-filing',
                    evidence_label='Synthetic filing names customer and direction',
                    valid_from=None, valid_until=None, weight=None)
        payload = {'format':'yelsky-disclosed-relationships-v1','decisions':[edge]}
        import_review_ledger(self.db, payload)
        supplier, customer = [self.db.execute(
            'SELECT entity_id FROM entity_issuer_links WHERE cik=?', (cik,)).fetchone()[0]
            for cik in ('0001811210', customer_cik)]
        outgoing = neighbors(self.db, supplier, as_of=NOW, direction='out', kind='supplies')
        incoming = neighbors(self.db, customer, as_of=NOW, direction='in', kind='supplies')
        self.assertEqual(len(outgoing), 1)
        self.assertEqual(outgoing, incoming)
        self.assertEqual(outgoing[0]['target_node'], customer)
        self.assertIsNone(outgoing[0]['weight'])
        self.assertEqual(neighbors(self.db, supplier, as_of=NOW, direction='in', kind='supplies'), [])
        self.assertEqual(neighbors(self.db, customer, as_of=NOW, direction='out', kind='supplies'), [])
        self.assertEqual(neighbors(self.db, supplier, as_of='2026-01-01T00:00:00Z'), [])
        import_review_ledger(self.db, payload)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM disclosed_relationship_edges').fetchone()[0], 1)

    def test_only_confirmed_edges_with_review_metadata_are_imported(self):
        bad = ledger(); bad['decisions'][0]['decision'] = 'rejected'
        with self.assertRaisesRegex(ValueError, 'only_confirmations'):
            import_review_ledger(self.db, bad)
        bad = ledger(); bad['decisions'][0]['note'] = ''
        with self.assertRaisesRegex(ValueError, 'review_metadata_required'):
            import_review_ledger(self.db, bad)
        bad = ledger(); bad['decisions'][0]['evidence_url'] = 'http://example.invalid/source'
        with self.assertRaisesRegex(ValueError, 'edge_evidence_required'):
            import_review_ledger(self.db, bad)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM sqlite_master WHERE type="table" AND name="disclosed_relationship_edges"').fetchone()[0], 1)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM disclosed_relationship_edges').fetchone()[0], 0)

    def test_export_round_trip_preserves_audit_provenance(self):
        import_review_ledger(self.db, ledger())
        output = Path(self.temp.name) / 'graph.json'
        result = export_ledger(self.db, output)
        self.assertEqual(result['edges'], 2)
        exported = __import__('json').loads(output.read_text())
        self.assertEqual(exported['format'], 'yelsky-disclosed-relationships-v1')
        supplier_decision = next(item for item in exported['decisions'] if item['kind'] == 'supplies')
        self.assertEqual(supplier_decision['reviewer'], 'Analyst')
        self.assertEqual(supplier_decision['source']['legal_name'], 'Synthetic Battery Supplier, Inc.')
        self.assertTrue(supplier_decision['candidate_id'])
        self.assertEqual(supplier_decision['reviewed_at'], NOW)
        self.assertNotEqual(supplier_decision['reviewed_at'], supplier_decision['observed_at'])
        reimport = import_review_ledger(self.db, exported)
        self.assertEqual(reimport['confirmed'], 2)

    def test_migration_keeps_legacy_review_time_unknown(self):
        from research.disclosed_relationships import migrate
        import json
        import_review_ledger(self.db, ledger())
        before = self.db.execute('SELECT COUNT(*) FROM disclosed_relationship_edges').fetchone()[0]
        self.db.execute('ALTER TABLE disclosed_relationship_edges DROP COLUMN reviewed_at')
        migrate(self.db)
        migrate(self.db)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM disclosed_relationship_edges').fetchone()[0], before)
        self.assertTrue(all(row[0] is None for row in self.db.execute('SELECT reviewed_at FROM disclosed_relationship_edges')))
        output = Path(self.temp.name) / 'legacy.json'
        export_ledger(self.db, output)
        self.assertTrue(all(row['reviewed_at'] is None for row in json.loads(output.read_text())['decisions']))

    def test_invalid_review_timestamp_is_rejected_atomically(self):
        bad = ledger()
        bad['decisions'][1]['reviewed_at'] = 'not-a-date'
        with self.assertRaises(ValueError):
            import_review_ledger(self.db, bad)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM disclosed_relationship_edges').fetchone()[0], 0)

    def test_import_is_atomic_when_a_later_confirmation_is_invalid(self):
        invalid = ledger()
        invalid['decisions'][1]['valid_from'] = '2027-01-01T00:00:00Z'
        invalid['decisions'][1]['valid_until'] = '2026-12-31T00:00:00Z'
        with self.assertRaisesRegex(ValueError, 'invalid_interval'):
            import_review_ledger(self.db, invalid)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM disclosed_relationship_edges').fetchone()[0], 0)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM disclosed_legal_parties').fetchone()[0], 0)


if __name__ == '__main__':
    unittest.main()
