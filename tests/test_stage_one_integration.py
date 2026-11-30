"""Combined Stage 1 synthetic integration gate; not production acceptance."""
import sqlite3
import unittest
from decimal import Decimal

from research import accounting, corporate_actions, entities, fx, listing_lifecycle
from research.database import SCHEMA


class StageOneIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.executescript(SCHEMA)
        self.db.execute("INSERT INTO issuers VALUES ('0000000001','Fixture Issuer',NULL,NULL,'2026-01-01')")
        self.db.execute("INSERT INTO listing_snapshots VALUES ('one','2026-01-01T00:00:00Z','n','o','sec','','')")
        self.db.execute("INSERT INTO securities(ticker,exchange,cik,security_type,classification,last_seen_snapshot_id) "
                        "VALUES ('AAA','NASDAQ','0000000001','equity','review','one')")
        self.security = self.db.execute("SELECT security_id FROM securities").fetchone()[0]
        self.db.commit()
        self.legacy = self.snapshot()
        for module in (entities, listing_lifecycle, corporate_actions, fx, accounting):
            module.migrate(self.db)
            module.migrate(self.db)
        self.issuer = self.db.execute("SELECT entity_id FROM entity_issuer_links WHERE cik='0000000001'").fetchone()[0]
        self.public = "2026-01-02T00:00:00Z"
        self.known = "2026-01-03T00:00:00Z"
        self.reviewed = "2026-01-04T00:00:00Z"
        self.cutoffs = dict(as_of_public="2026-01-05T00:00:00Z", as_of_known="2026-01-05T00:00:00Z")
        self.temporal = self.cutoffs | dict(as_of_valid="2026-01-05T00:00:00Z")
        self.evidence = dict(evidence_url="https://example.test/fixture", reviewer="fixture",
            public_available_at=self.public, first_known_at=self.known, reviewed_at=self.reviewed)
        self.instrument = entities.create_instrument(self.db, instrument_type="equity_share",
            instrument_id="00000000-0000-0000-0000-000000000011",
            evidence_url=self.evidence["evidence_url"], reviewer="fixture", note="Synthetic instrument",
            created_at=self.reviewed)
        self.scope = dict(source="fixture", standard="IFRS", taxonomy="urn:fixture:ifrs",
            taxonomy_version="2025", tag="Revenue", period_basis="duration", unit="EUR",
            currency="EUR", dimensions={})

    def snapshot(self):
        return {table: [tuple(row) for row in self.db.execute("SELECT * FROM " + table)]
                for table in ("issuers", "securities", "listing_snapshots", "financial_facts", "prices", "screen_results")}

    def populate(self):
        link = self.evidence | dict(source="fixture", note="Explicit reviewed link",
            valid_from="2026-01-01T00:00:00Z", valid_until_status="open")
        entities.link_listing_instrument(self.db, security_id=self.security, instrument_id=self.instrument, **link)
        entities.link_instrument_issuer(self.db, instrument_id=self.instrument, issuer_entity_id=self.issuer, **link)
        event_evidence = self.evidence | dict(source="fixture", observed_at=self.known, review_note="Synthetic event")
        event = listing_lifecycle.record_event(self.db, lifecycle_id="00000000-0000-0000-0000-000000000022",
            security_id=self.security, event_type="listed", effective_at="2026-01-01T00:00:00Z",
            source_record_id="listing-1", **event_evidence)
        action = corporate_actions.record_observation(self.db, security_id=self.security,
            action_type="split", effective_date="2026-01-03", ratio_numerator="2", ratio_denominator="1",
            source_record_id="action-1", **event_evidence)
        fact_evidence = self.evidence | dict(observed_at=self.known, rationale="Synthetic fact and mapping")
        fact = accounting.record_fact(self.db, entity_id=self.issuer, source_record_id="fact-1",
            filing_id="filing-1", period_start="2025-01-01", period_end="2025-12-31",
            raw_value="100.00", scope=self.scope, evidence=fact_evidence)
        accounting.record_mapping(self.db, mapping_version="v1", canonical_concept="revenue",
            scope=self.scope, evidence=fact_evidence)
        rate = fx.record_rate_observation(self.db, fixing_date="2025-12-31",
            base_currency="EUR", quote_currency="USD", rate="1.25", rate_kind="reference_fixing",
            source="fixture", source_series_key="fixture:EUR/USD", source_record_id="rate-1",
            revision_key="r1", evidence_url="https://example.test/fx", first_known_at=self.known,
            retrieved_at=self.known, public_availability_precision="timestamp",
            public_available_at=self.public, source_rate_value="1.25")
        return event, action, fact, rate

    def test_reviewed_path_and_exact_fx_no_legacy_mutation(self):
        event, action, fact, rate = self.populate()
        listing, = entities.resolve_listing_instruments(self.db, self.security, **self.temporal)
        issuer, = entities.resolve_instrument_issuers(self.db, listing["instrument_id"], **self.temporal)
        self.assertEqual(issuer["issuer_entity_id"], self.issuer)
        lifecycle, = listing_lifecycle.events_as_of(self.db, **self.temporal)
        self.assertEqual(lifecycle["observation_id"], event)
        corp, = corporate_actions.observations_for_instrument(self.db, self.instrument, **self.temporal)
        self.assertEqual(corp["observation_id"], action)
        normalized, = accounting.normalize_as_of(self.db, entity_id=issuer["issuer_entity_id"],
            mapping_version="v1", **self.cutoffs)
        self.assertEqual(normalized["status"], "mapped")
        self.assertEqual(normalized["fact"]["fact_id"], fact)
        raw = normalized["fact"]
        # Explicit fixture-only conversion date; no default accounting FX policy.
        converted = fx.convert_amount(self.db, amount=raw["raw_value"], base_currency=raw["currency"],
            quote_currency="USD", fixing_date=raw["period_end"], rate_kind="reference_fixing", **self.cutoffs)
        self.assertEqual(Decimal(converted["converted_amount"]), Decimal("125"))
        self.assertEqual(converted["observation_id"], rate)
        self.assertEqual(raw["raw_value"], "100.00")
        self.assertEqual(self.snapshot(), self.legacy)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_no_lookahead_unknown_mapping_or_missing_fx(self):
        self.populate()
        early = self.cutoffs | dict(as_of_known="2026-01-02T23:59:59Z")
        early_valid = early | dict(as_of_valid=self.temporal["as_of_valid"])
        self.assertEqual(entities.resolve_listing_instruments(self.db, self.security, **early_valid), [])
        self.assertEqual(listing_lifecycle.events_as_of(self.db, **early_valid), [])
        self.assertEqual(corporate_actions.observations_for_instrument(self.db, self.instrument, **early_valid), [])
        self.assertEqual(accounting.normalize_as_of(self.db, entity_id=self.issuer, mapping_version="v1", **early), [])
        query = dict(amount="100", base_currency="EUR", quote_currency="USD",
                     fixing_date="2025-12-31", rate_kind="reference_fixing")
        self.assertIsNone(fx.convert_amount(self.db, **query, **early))
        self.assertIsNone(fx.convert_amount(self.db, **(query | dict(fixing_date="2026-01-01")), **self.cutoffs))
        result, = accounting.normalize_as_of(self.db, entity_id=self.issuer, mapping_version="unknown", **self.cutoffs)
        self.assertEqual(result["status"], "unmapped")

    def test_reverse_rollback_and_reapply_preserve_legacy(self):
        self.populate()
        self.db.commit()
        self.db.execute("CREATE TABLE caller_owned(value TEXT)")
        self.db.execute("INSERT INTO caller_owned VALUES ('keep')")
        for module in (accounting, fx, corporate_actions, listing_lifecycle, entities):
            module.rollback(self.db)
            module.rollback(self.db)
        self.assertEqual(self.snapshot(), self.legacy)
        self.assertEqual(self.db.execute("SELECT value FROM caller_owned").fetchone()[0], "keep")
        for module in (entities, listing_lifecycle, corporate_actions, fx, accounting):
            module.migrate(self.db)
        self.assertEqual(self.snapshot(), self.legacy)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])
        self.assertEqual(accounting.normalize_as_of(self.db, entity_id=self.issuer, mapping_version="v1", **self.cutoffs), [])


if __name__ == "__main__":
    unittest.main()
