"""Synthetic CORE-007 acceptance tests. No provider or network access."""
import sqlite3
import unittest

from research import accounting
from research.database import SCHEMA
from research.entities import migrate as migrate_entities


class AccountingTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.addCleanup(self.db.close)
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.executescript(SCHEMA)
        migrate_entities(self.db)
        self.db.execute("INSERT INTO entity_registry VALUES ('issuer-1','issuer','2025-01-01')")
        self.db.execute("INSERT INTO entity_registry VALUES ('listing-1','listing','2025-01-01')")
        self.db.commit()
        accounting.migrate(self.db)
        self.scope = dict(source="fixture", standard="US-GAAP", taxonomy="urn:fixture:gaap",
                          taxonomy_version="2025", tag="Revenue", period_basis="duration",
                          unit="USD", currency="USD", dimensions={})
        self.evidence = dict(public_available_at="2026-01-02T00:00:00Z",
            first_known_at="2026-01-03T00:00:00Z", observed_at="2026-01-03T00:00:01Z",
            reviewed_at="2026-01-04T00:00:00Z", evidence_url="https://example.org/fixture",
            reviewer="fixture-reviewer", rationale="Synthetic source reviewed")

    def fact(self, **changes):
        return accounting.record_fact(self.db, **(dict(entity_id="issuer-1",
            source_record_id="fact-1", filing_id="filing-1", period_start="2025-01-01",
            period_end="2025-12-31", raw_value="100.000", scope=self.scope,
            evidence=self.evidence) | changes))

    def mapping(self, **changes):
        return accounting.record_mapping(self.db, **(dict(mapping_version="v1",
            canonical_concept="revenue", scope=self.scope, evidence=self.evidence) | changes))

    def query(self, **changes):
        return accounting.normalize_as_of(self.db, **(dict(entity_id="issuer-1",
            mapping_version="v1", as_of_public="2026-01-05T00:00:00Z",
            as_of_known="2026-01-05T00:00:00Z") | changes))

    def test_idempotence_exact_mapping_and_raw_value(self):
        fact = self.fact()
        mapping = self.mapping()
        self.assertEqual(fact, self.fact())
        self.assertEqual(mapping, self.mapping())
        result, = self.query()
        self.assertEqual(result["status"], "mapped")
        self.assertEqual(result["canonical_concept"], "revenue")
        self.assertEqual(result["fact"]["raw_value"], "100.000")
        self.assertEqual(result["mapping_candidates"][0]["mapping_id"], mapping)
        self.assertEqual(result["fact"]["filing_id"], "filing-1")

    def test_cutoffs_and_restated_facts(self):
        original = self.fact()
        self.mapping()
        self.assertEqual(self.query(as_of_public="2026-01-01T23:59:59Z"), [])
        self.assertEqual(self.query(as_of_known="2026-01-03T23:59:59Z"), [])
        late = self.evidence | dict(public_available_at="2026-02-01T00:00:00Z",
            first_known_at="2026-02-02T00:00:00Z", observed_at="2026-02-02T00:00:01Z",
            reviewed_at="2026-02-03T00:00:00Z")
        restatement = self.fact(raw_value="90", filing_id="filing-amendment", evidence=late)
        self.assertNotEqual(original, restatement)
        self.assertEqual(len(self.query()), 1)
        self.assertEqual(len(self.query(as_of_public="2026-03-01T00:00:00Z")), 1)
        rows = self.query(as_of_public="2026-03-01T00:00:00Z", as_of_known="2026-03-01T00:00:00Z")
        self.assertEqual({r["fact"]["raw_value"] for r in rows}, {"100.000", "90"})

    def test_late_mapping_no_lookahead_and_no_version_fallback(self):
        self.fact()
        late = self.evidence | dict(reviewed_at="2026-02-01T00:00:00Z")
        self.mapping(evidence=late)
        self.assertEqual(self.query()[0]["status"], "unmapped")
        self.assertEqual(self.query(as_of_known="2026-02-02T00:00:00Z")[0]["status"], "mapped")
        self.assertEqual(self.query(mapping_version="v2", as_of_known="2026-02-02T00:00:00Z")[0]["status"], "unmapped")

    def test_ambiguity_and_scope_isolation(self):
        self.fact()
        for changes in ({"source":"different"}, {"standard":"IFRS"},
                        {"taxonomy":"urn:other"}, {"taxonomy_version":"2024"},
                        {"tag":"Other"}, {"period_basis":"instant"}, {"unit":"shares", "currency":""},
                        {"unit":"EUR", "currency":"EUR"}, {"dimensions":{"Region":"US"}}):
            self.mapping(scope=self.scope | changes)
        self.assertEqual(self.query()[0]["status"], "unmapped")
        self.mapping()
        self.mapping(canonical_concept="other_revenue")
        result, = self.query()
        self.assertEqual(result["status"], "ambiguous")
        self.assertIsNone(result["canonical_concept"])
        self.assertEqual(len(result["mapping_candidates"]), 2)

    def test_ifrs_and_dimension_order(self):
        scope = self.scope | dict(standard="IFRS", taxonomy="urn:fixture:ifrs",
            tag="RevenueIFRS", dimensions={"AxisA":"Member1", "AxisB":"Member2"})
        self.fact(scope=scope)
        self.mapping(scope=scope | dict(dimensions={"AxisB":"Member2", "AxisA":"Member1"}))
        self.assertEqual(self.query()[0]["canonical_concept"], "revenue")

    def test_invalid_inputs_and_issuer_only(self):
        for changes in ({"entity_id":"unknown"}, {"entity_id":"listing-1"},
                        {"raw_value":"NaN"}, {"raw_value":"1_000"},
                        {"period_start":"2026-01-01"}, {"period_end":"2025-02-30"},
                        {"scope":self.scope | {"period_basis":"instant"}},
                        {"scope":self.scope | {"currency":"usd"}},
                        {"scope":self.scope | {"dimensions":None}},
                        {"evidence":self.evidence | {"first_known_at":"2025-01-01T00:00:00Z"}},
                        {"evidence":self.evidence | {"reviewed_at":"2026-01-04"}},
                        {"evidence":self.evidence | {"evidence_url":"https://"}}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.fact(**changes)
        self.assertEqual(self.query(), [])

    def test_timezone_precision_and_instant(self):
        scope = self.scope | dict(period_basis="instant", tag="Cash")
        evidence = self.evidence | dict(public_available_at="2026-01-01T19:00:00-05:00")
        self.fact(scope=scope, evidence=evidence, period_start=None)
        self.mapping(scope=scope, canonical_concept="cash")
        result, = self.query(as_of_public="2026-01-02T00:00:00Z")
        self.assertEqual(result["fact"]["public_available_at"], "2026-01-02T00:00:00.000000+00:00")
        self.assertEqual(result["canonical_concept"], "cash")

    def test_as_reported_facts_cannot_end_after_publication_in_utc(self):
        # The offset timestamp is still Jan 2 in the pilot's UTC calendar.
        evidence = self.evidence | dict(public_available_at="2026-01-03T01:00:00+02:00")
        for standard, basis, start in (("US-GAAP", "duration", "2025-01-01"),
                                       ("IFRS", "instant", None)):
            scope = self.scope | dict(standard=standard, period_basis=basis)
            with self.subTest(standard=standard):
                with self.assertRaises(ValueError):
                    self.fact(scope=scope, period_start=start, period_end="2026-01-03", evidence=evidence)
                self.fact(scope=scope, period_start=start, period_end="2026-01-02", evidence=evidence)
        self.assertEqual([r["fact"]["period_end"] for r in self.query()], ["2026-01-02"] * 2)

    def test_preexisting_forward_dated_fact_is_preserved_but_never_normalized(self):
        original = self.fact()
        bad = self.fact(filing_id="impossible")
        self.mapping()
        # Simulate a pre-upgrade row. A later cutoff cannot repair its chronology.
        self.db.execute("UPDATE accounting_fact_observations SET period_end='2026-12-31' WHERE fact_id=?",
                        (bad,))
        for cutoff in ("2026-01-05T00:00:00Z", "2027-03-01T00:00:00Z"):
            rows = self.query(as_of_public=cutoff, as_of_known=cutoff)
            self.assertEqual([r["fact"]["fact_id"] for r in rows], [original])
        self.assertEqual(self.db.execute("SELECT count(*) FROM accounting_fact_observations").fetchone()[0], 2)

    def test_reversible_migration_and_legacy_parity(self):
        self.db.execute("CREATE TABLE caller_work (value TEXT)")
        self.db.execute("INSERT INTO caller_work VALUES ('preserve')")
        self.fact()
        accounting.migrate(self.db)
        self.assertEqual(len(self.query()), 1)
        accounting.rollback(self.db)
        accounting.rollback(self.db)
        self.assertEqual(self.db.execute("SELECT value FROM caller_work").fetchone()[0], "preserve")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM entity_registry").fetchone()[0], 2)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM financial_facts").fetchone()[0], 0)
        accounting.migrate(self.db)
        self.assertEqual(self.query(), [])
        self.db.rollback()
        self.assertIsNotNone(self.db.execute("SELECT name FROM sqlite_master WHERE name='accounting_fact_observations'").fetchone())


if __name__ == "__main__":
    unittest.main()
