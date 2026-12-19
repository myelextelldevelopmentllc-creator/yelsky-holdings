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

    def populate(self, *, listing_end=None):
        link = self.evidence | dict(source="fixture", note="Explicit reviewed link",
            valid_from="2026-01-01T00:00:00Z", valid_until_status="open")
        entities.link_listing_instrument(self.db, security_id=self.security, instrument_id=self.instrument,
            **(link | dict(valid_until=listing_end, valid_until_status="known" if listing_end else "open")))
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

    def test_instrument_registration_limits_knowledge_not_economic_validity(self):
        # An imported assignment can have an earlier review than its local registry row.
        self.populate()
        entities.assign_instrument_identifier(self.db, instrument_id=self.instrument,
            scheme="ISIN", value="US0000000001", level="instrument", scope="US",
            valid_from_status="open", valid_until_status="open", source="fixture",
            note="Reviewed identifier", **self.evidence)
        reads = (
            (entities.resolve_instrument_identifier, ("ISIN", "US0000000001")),
            (entities.resolve_listing_instruments, (self.security,)),
            (entities.resolve_instrument_issuers, (self.instrument,)),
            (corporate_actions.observations_for_instrument, (self.instrument,)),
        )
        for created, expected in (("2026-01-04T19:00:00.000001-05:00", 0),
                                  ("invalid", 0), ("2026-01-04T19:00:00-05:00", 1)):
            self.db.execute("UPDATE instrument_registry SET created_at=? WHERE instrument_id=?",
                            (created, self.instrument))
            for read, args in reads:
                with self.subTest(created=created, query=read.__name__):
                    rows = read(self.db, *args, **(self.temporal | dict(
                        as_of_public=self.public, as_of_valid="2026-01-03T00:00:00Z")))
                    self.assertEqual(len(rows), expected)
                    if rows:
                        self.assertEqual(rows[0]["instrument_id"], self.instrument)
            # Independently reviewed listing evidence remains available.
            self.assertEqual(len(listing_lifecycle.events_as_of(self.db, **self.temporal)), 1)
            self.assertEqual(len(corporate_actions.observations_as_of(self.db, **self.cutoffs)), 1)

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

    def test_replay_across_ticker_change_and_amended_filing(self):
        change = "2026-01-06T00:00:00Z"
        amendment_public = "2026-01-07T00:00:00Z"
        amendment_known = "2026-01-08T00:00:00Z"
        amendment_reviewed = "2026-01-09T00:00:00Z"
        _, split, original, rate = self.populate(listing_end=change)
        successor = self.db.execute(
            "INSERT INTO securities(ticker,exchange,cik,security_type,classification,last_seen_snapshot_id) "
            "VALUES ('BBB','NASDAQ','0000000001','equity','review','one')"
        ).lastrowid
        entities.link_listing_instrument(self.db, security_id=successor, instrument_id=self.instrument,
            source="fixture", note="Reviewed ticker change", valid_from=change, valid_until_status="open",
            **(self.evidence | dict(public_available_at=change, first_known_at=change, reviewed_at=change)))
        amended = accounting.record_fact(self.db, entity_id=self.issuer, source_record_id="fact-2",
            filing_id="filing-1-amended", period_start="2025-01-01", period_end="2025-12-31",
            raw_value="120.00", scope=self.scope, evidence=self.evidence | dict(
                public_available_at=amendment_public, first_known_at=amendment_known,
                observed_at=amendment_known, reviewed_at=amendment_reviewed, rationale="Synthetic amendment"))

        def replay(security_id, public, known, valid):
            cutoffs = dict(as_of_public=public, as_of_known=known)
            temporal = cutoffs | dict(as_of_valid=valid)
            listing, = entities.resolve_listing_instruments(self.db, security_id, **temporal)
            instrument = listing["instrument_id"]
            issuer, = entities.resolve_instrument_issuers(self.db, instrument, **temporal)
            # Resolve the split against the listing assignment on the action date.
            action_time = cutoffs | dict(as_of_valid="2026-01-03T00:00:00Z")
            actions = corporate_actions.observations_for_instrument(self.db, instrument, **action_time)
            rows = accounting.normalize_as_of(self.db, entity_id=issuer["issuer_entity_id"],
                mapping_version="v1", **cutoffs)
            converted = {}
            for row in rows:
                self.assertEqual(row["status"], "mapped")
                raw = row["fact"]
                result = fx.convert_amount(self.db, amount=raw["raw_value"], base_currency=raw["currency"],
                    quote_currency="USD", fixing_date=raw["period_end"], rate_kind="reference_fixing", **cutoffs)
                converted[raw["fact_id"]] = (raw["filing_id"], Decimal(result["converted_amount"]),
                    result["observation_id"])
            return instrument, [action["observation_id"] for action in actions], converted

        before = (self.security, self.cutoffs["as_of_public"], self.cutoffs["as_of_known"],
            self.temporal["as_of_valid"])
        after = (successor, amendment_public, amendment_reviewed, amendment_reviewed)
        expected_original = self.instrument, [split], {original: ("filing-1", Decimal("125"), rate)}
        self.assertEqual(replay(*before), expected_original)
        self.assertEqual(replay(successor, amendment_public, amendment_known, amendment_known), expected_original)
        self.assertEqual(replay(successor, change, amendment_reviewed, amendment_reviewed), expected_original)
        expected_after = self.instrument, [split], expected_original[2] | {
            amended: ("filing-1-amended", Decimal("150"), rate)}
        self.assertEqual(replay(*after), expected_after)
        self.assertEqual(replay(*before), expected_original)
        self.assertEqual(replay(*after), expected_after)
        self.assertEqual(entities.resolve_listing_instruments(self.db, self.security,
            as_of_public=change, as_of_known=change, as_of_valid=change), [])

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
