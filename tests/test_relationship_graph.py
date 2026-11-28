"""Synthetic evidence edges only; no claim about real companies."""
import sqlite3
import unittest

from research.relationship_graph import add_edge, migrate, neighbors, rollback


class GraphTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.db.execute('CREATE TABLE entity_registry (entity_id TEXT PRIMARY KEY, kind TEXT)')
        self.db.executemany('INSERT INTO entity_registry VALUES (?,?)',
                            [('supplier', 'issuer'), ('customer', 'issuer'), ('listing', 'listing')])
        migrate(self.db)

    def edge(self, **kwargs):
        values = dict(source_entity='supplier', target_entity='customer', kind='supplies',
                      evidence_url='https://example.invalid/filing',
                      evidence_label='Synthetic disclosed supplier',
                      observed_at='2025-03-01T00:00:00Z',
                      valid_from='2025-01-01T00:00:00Z',
                      valid_until='2026-01-01T00:00:00Z')
        values.update(kwargs)
        return add_edge(self.db, **values)

    def test_direction_observation_and_effective_cutoffs(self):
        edge_id = self.edge()
        self.assertEqual(self.edge(), edge_id)
        self.assertEqual(len(neighbors(self.db, 'supplier', as_of='2025-04-01T00:00:00Z')), 1)
        self.assertEqual(len(neighbors(self.db, 'customer', direction='in',
                                       as_of='2025-04-01T00:00:00Z')), 1)
        self.assertEqual(neighbors(self.db, 'customer', as_of='2025-04-01T00:00:00Z'), [])
        self.assertEqual(neighbors(self.db, 'supplier', as_of='2025-02-01T00:00:00Z'), [])
        self.assertEqual(neighbors(self.db, 'supplier', as_of='2026-02-01T00:00:00Z'), [])
        self.assertEqual(neighbors(self.db, 'supplier', as_of='2025-04-01T00:00:00Z', kind='owns'), [])

    def test_unknown_relationship_missing_and_evidence_required(self):
        self.assertEqual(neighbors(self.db, 'supplier', as_of='2025-04-01T00:00:00Z'), [])
        for overrides in ({'evidence_url': ''}, {'evidence_url': 'http://example.invalid'},
                          {'target_entity': 'listing'}, {'target_entity': 'unknown'},
                          {'weight': 2}, {'observed_at': '2025-03-01'}):
            with self.subTest(overrides=overrides), self.assertRaises(ValueError):
                self.edge(**overrides)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM relationship_edges').fetchone()[0], 0)

    def test_reversible_and_caller_transaction_preserved(self):
        self.db.commit()
        self.db.execute("INSERT INTO entity_registry VALUES ('third', 'issuer')")
        self.edge()
        rollback(self.db)
        self.db.rollback()
        self.assertIsNone(self.db.execute("SELECT entity_id FROM entity_registry WHERE entity_id='third'").fetchone())
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM entity_registry").fetchone()[0], 3)
        migrate(self.db)
        self.assertEqual(self.db.execute('SELECT COUNT(*) FROM relationship_edges').fetchone()[0], 0)


if __name__ == '__main__':
    unittest.main()
