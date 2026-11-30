"""Do not convert named filing counterparties to edges without verified IDs."""
import sqlite3
import unittest

from research.database import SCHEMA
from research.entities import migrate
from research.relationship_graph import migrate as migrate_graph
from research.sec_relationship_seed import DISCLOSED_PARTIES, seed_inseego_manufacturers


class SeedTests(unittest.TestCase):
    def test_unresolved_counterparties_stay_pending_and_create_no_edges(self):
        db = sqlite3.connect(':memory:')
        db.row_factory = sqlite3.Row
        db.executescript(SCHEMA)
        db.execute("INSERT INTO issuers VALUES ('0001022652','Inseego Corp.','','','2026-02-20')")
        migrate(db)
        migrate_graph(db)
        focal = db.execute("SELECT entity_id FROM entity_issuer_links WHERE cik='0001022652'").fetchone()[0]
        result = seed_inseego_manufacturers(db, issuer_entity_id=focal, counterparty_entities={})
        self.assertEqual([x['status'] for x in result], ['pending_identity'] * len(DISCLOSED_PARTIES))
        self.assertEqual(db.execute('SELECT COUNT(*) FROM relationship_edges').fetchone()[0], 0)

    def test_name_prefix_alone_is_not_identity_review(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.executescript(SCHEMA)
        db.executemany("INSERT INTO issuers VALUES (?,?,NULL,NULL,'2026-02-20')", [
            ('0001022652','Inseego Corp.'), ('0000000002','HON HAI PRECISION INDUSTRY Synthetic Test Only')])
        migrate(db)
        migrate_graph(db)
        focal = db.execute("SELECT entity_id FROM entity_issuer_links WHERE cik='0001022652'").fetchone()[0]
        party = db.execute("SELECT entity_id FROM entity_issuer_links WHERE cik='0000000002'").fetchone()[0]
        mapping = {DISCLOSED_PARTIES[0]['name']: party}
        out = seed_inseego_manufacturers(db, issuer_entity_id=focal, counterparty_entities=mapping)
        self.assertEqual(out[0]['status'], 'pending_identity_review')
        self.assertEqual(db.execute('SELECT COUNT(*) FROM relationship_edges').fetchone()[0], 0)
        review = {DISCLOSED_PARTIES[0]['name']: {
            'cik':'0000000003','identity_evidence_url':'https://example.invalid/identity',
            'reviewer':'Synthetic reviewer','note':'Synthetic wrong CIK'}}
        out = seed_inseego_manufacturers(db, issuer_entity_id=focal, counterparty_entities=mapping,
                                         identity_reviews=review)
        self.assertEqual(out[0]['status'], 'pending_identity_review')
        self.assertEqual(db.execute('SELECT COUNT(*) FROM relationship_edges').fetchone()[0], 0)

    def test_wrong_focal_issuer_is_not_seeded(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.executescript(SCHEMA)
        db.execute("INSERT INTO issuers VALUES ('0001033767','Unrelated Synthetic Issuer','','','2026-02-20')")
        migrate(db)
        migrate_graph(db)
        focal = db.execute("SELECT entity_id FROM entity_issuer_links WHERE cik='0001033767'").fetchone()[0]
        result = seed_inseego_manufacturers(db, issuer_entity_id=focal, counterparty_entities={})
        self.assertEqual([x['status'] for x in result], ['pending_focal_identity'] * len(DISCLOSED_PARTIES))
        self.assertEqual(db.execute('SELECT COUNT(*) FROM relationship_edges').fetchone()[0], 0)

    def test_wrong_cik_entity_kind_is_rejected(self):
        db = sqlite3.connect(':memory:')
        db.row_factory = sqlite3.Row
        db.executescript(SCHEMA)
        db.executemany("INSERT INTO issuers VALUES (?,?,NULL,NULL,'2026-02-20')", [
            ('0001022652','Inseego Corp.'), ('0001033767','United Microelectronics Corp.')])
        migrate(db)
        migrate_graph(db)
        focal = db.execute("SELECT entity_id FROM entity_issuer_links WHERE cik='0001022652'").fetchone()[0]
        other = db.execute("SELECT entity_id FROM entity_issuer_links WHERE cik='0001033767'").fetchone()[0]
        result = seed_inseego_manufacturers(
            db, issuer_entity_id=focal,
            counterparty_entities={DISCLOSED_PARTIES[0]['name']: other})
        self.assertEqual(result[0]['status'], 'pending_identity_mismatch')
        self.assertEqual(db.execute('SELECT COUNT(*) FROM relationship_edges').fetchone()[0], 0)
        db.close()


if __name__ == '__main__':
    unittest.main()
