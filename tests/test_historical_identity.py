"""Exercise retained identity evidence through SEC imports, reviewed reads and CSV."""
import csv
import hashlib
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

from research import database, entities
from research.cli import export_snapshot

FIRST = "2026-12-19T12:00:00Z"
SECOND = "2026-12-19T12:00:00.000001Z"
AFTER = "2026-12-25T12:00:00Z"
OLD = "0000000011"
NEW = "0000000022"
FIGI = "BBG000000011"
EVIDENCE = dict(public_available_at=FIRST, first_known_at=FIRST, reviewed_at=FIRST,
                source="fixture", reviewer="fixture", evidence_url="https://example.org/evidence",
                valid_from_status="open", valid_until_status="open", note="Reviewed identity")


def clocks(instant):
    return dict(as_of_public=instant, as_of_known=instant, as_of_valid=instant)


def receipt(data, timestamp):
    return dict(sha256=hashlib.sha256(json.dumps(data).encode()).hexdigest(),
                retrieved_at=timestamp, cache_path="fixture", url="https://example.org/receipt")


class IdentityHistoryTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.row_factory = sqlite3.Row
        self.db.executescript(database.SCHEMA)
        self.first = self.tickers(FIRST, "Original")
        self.directory("one", FIRST, OLD)
        self.slot = self.db.execute("SELECT security_id FROM securities WHERE exchange='N'").fetchone()[0]
        entities.migrate(self.db)
        self.instrument = entities.create_instrument(
            self.db, instrument_type="equity_share", created_at=FIRST,
            reviewer="fixture", evidence_url="https://example.org/instrument", note="Reviewed")
        self.issuer, = entities.resolve(self.db, "CIK", OLD)
        self.review()

    def tickers(self, stamp, name):
        data = {"0": {"cik_str": OLD, "ticker": "ABC", "title": name},
                "1": {"cik_str": NEW, "ticker": "XYZ", "title": "Another issuer"}}
        return database.import_tickers(self.db, data, receipt(data, stamp))["snapshot_id"]

    def directory(self, key, stamp, cik, *, absent=False):
        self.db.execute("INSERT INTO listing_snapshots VALUES (?,?,'n','o',?,'','')",
                        (key, stamp, self.first))
        rows = [("A", NEW)] if absent else [("A", NEW), ("N", cik)]
        self.db.executemany("INSERT INTO listing_observations VALUES "
                            "(?,'ABC',?,'Class A shares','N','N','review','',?,'fixture')",
                            [(key, venue, value) for venue, value in rows])
        database.sync_securities(self.db, key)

    def review(self):
        entities.assign_listing_identifier(self.db, scheme="FIGI", value=FIGI, scope="N",
                                           security_id=self.slot, **EVIDENCE)
        entities.link_instrument_issuer(self.db, instrument_id=self.instrument,
                                        issuer_entity_id=self.issuer, **EVIDENCE)

    def listing(self, stamp=FIRST, **overrides):
        row, = entities.resolve_listing_identifier(self.db, "FIGI", FIGI, scope="N",
                                                   **(clocks(stamp) | overrides))
        return row

    def issuer_name(self, stamp=FIRST, **overrides):
        row, = entities.resolve_instrument_issuers(self.db, self.instrument,
                                                  **(clocks(stamp) | overrides))
        self.assertEqual(row["cik"], OLD)
        return row["issuer_name"]

    def test_slot_reuse_does_not_transfer_the_new_cik_to_an_old_figi(self):
        self.directory("two", SECOND, NEW)
        self.review()  # Idempotent re-entry cannot refresh the evidence.
        entities.migrate(self.db)
        self.db.execute("PRAGMA query_only=ON")
        self.assertEqual(self.listing()["cik"], OLD)
        self.assertEqual(self.listing(AFTER, as_of_valid=FIRST)["cik"], OLD)
        self.assertIsNone(self.listing(SECOND)["cik"])

    def test_late_review_cannot_introduce_newer_directory_evidence(self):
        evidence = dict(EVIDENCE, reviewed_at=AFTER, first_known_at=AFTER)
        entities.assign_listing_identifier(self.db, scheme="FIGI", value="BBG000000044",
                                            scope="N", security_id=self.slot, **evidence)
        self.directory("two", SECOND, NEW)
        row, = entities.resolve_listing_identifier(self.db, "FIGI", "BBG000000044",
                                                   **dict(clocks(FIRST), as_of_known=AFTER))
        self.assertEqual(row["cik"], OLD)
        self.assertEqual(row.get("cik_snapshot_ids"), ["one"])

    def test_zero_is_not_a_cik_even_in_legacy_rows(self):
        self.db.execute("INSERT INTO issuers VALUES ('0000000000','Invalid',NULL,NULL,?)", (FIRST,))
        self.db.execute("UPDATE listing_observations SET cik='0000000000' WHERE exchange='N'")
        self.assertIsNone(self.listing()["cik"])
        self.assertEqual(self.listing()["cik_basis"], "invalid_cik")

    def test_missing_slot_and_same_instant_conflict_do_not_guess_an_issuer(self):
        self.directory("two", SECOND, OLD, absent=True)
        self.assertIsNone(self.listing(SECOND)["cik"])
        self.directory("three", AFTER, NEW)
        self.directory("four", "2026-12-25T07:00:00-05:00", OLD)
        self.assertIsNone(self.listing(AFTER)["cik"])
        self.assertEqual(self.listing()["cik"], OLD)

    def test_same_slot_unresolved_observation_does_not_erase_prior_cik(self):
        self.directory("two", SECOND, None)
        self.assertEqual(self.listing()["cik"], OLD)
        self.assertIsNone(self.listing(SECOND)["cik"])

    def test_issuer_correction_respects_each_clock_and_exact_utc_precision(self):
        submission = {"cik": OLD, "name": "Revised", "tickers": [], "exchanges": []}
        database.import_submissions(self.db, submission, receipt(submission, SECOND))
        self.db.execute("UPDATE issuers SET name='Unverified' WHERE cik=?", (OLD,))
        self.db.execute("PRAGMA query_only=ON")
        for key in clocks(FIRST):
            with self.subTest(clock=key):
                self.assertEqual(self.issuer_name(AFTER, **{key: FIRST}), "Original")
        self.assertEqual(self.issuer_name("2026-12-19T07:00:00.000001-05:00"), "Revised")

    def test_same_instant_name_conflict_remains_unresolved_until_later_evidence(self):
        self.tickers(SECOND, "First claim")
        self.tickers("2026-12-19T07:00:00.000001-05:00", "Other claim")
        self.tickers(AFTER, "Correction")
        self.assertIsNone(self.issuer_name(SECOND))
        self.assertEqual(self.issuer_name(AFTER), "Correction")
        self.assertEqual(self.issuer_name(), "Original")

    def test_ingest_and_directory_match_export_after_source_reversion(self):
        from research.batch import latest_candidates
        from research.listings import build_universe

        revised = {"0": {"ticker": "ABC", "title": "Other issuer", "cik_str": NEW}}
        database.import_tickers(self.db, revised, receipt(revised, "2026-12-20T00:00:00Z"))
        self.tickers(AFTER, "Original")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            nasdaq, other = root / "nasdaq.txt", root / "other.txt"
            nasdaq.write_text("Symbol|Security Name|Test Issue|ETF\nABC|ABC Common Stock|N|N\n"
                              "File Creation Time: 1219202612:00|||\n")
            other.write_text("ACT Symbol|Security Name|Exchange|ETF|Test Issue\n"
                             "XYZ|XYZ Common Stock|N|N|N\nFile Creation Time: 1219202612:00||||\n")
            result = build_universe(self.db, nasdaq, other, root / "universe.csv")
        self.assertEqual((latest_candidates(self.db, 100), result["sec_snapshot_id"]),
                         ([OLD, NEW], self.first))

    def test_reobserved_ticker_payload_selects_latest_receipt_without_redating_original(self):
        self.tickers(SECOND, "Revised")
        self.assertEqual(self.tickers(AFTER, "Original"), self.first)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "snap.csv"
            for choice, stamp in [(None, AFTER), (self.first, FIRST)]:
                self.assertEqual(export_snapshot(self.db, path, choice)["snapshot_id"], self.first)
                with path.open() as stream:
                    row = next(csv.DictReader(stream))
                self.assertEqual((row["issuer_name"], row["observed_at_utc"]), ("Original", stamp))

    def test_snapshot_csv_retains_source_name_and_utc_order_across_revisions(self):
        self.tickers("2026-12-19T07:00:00.000001-05:00", "Revised")
        self.tickers("2026-12-19T11:00:00.1234567Z", "Invalid precision")
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "tickers.csv"
            for snapshot, expected in [(self.first, "Original"), (None, "Revised")]:
                with self.subTest(snapshot=snapshot):
                    export_snapshot(self.db, path, snapshot)
                    with path.open() as stream:
                        rows = list(csv.DictReader(stream))
                    self.assertEqual([(r["ticker"], r["issuer_name"]) for r in rows],
                                     [("ABC", expected), ("XYZ", "Another issuer")])

    def test_no_name_is_backfilled_from_a_later_import_into_an_old_snapshot(self):
        self.db.execute("INSERT INTO security_observations VALUES "
                        "('old',?,'ABC','','fixture','2020-01-01T00:00:00Z','unverified')", (OLD,))
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "legacy.csv"
            export_snapshot(self.db, path, "old")
            with path.open() as stream:
                self.assertEqual(next(csv.DictReader(stream))["issuer_name"], "")

    def test_companyfacts_without_a_name_does_not_displace_the_last_observation(self):
        facts = {"cik": OLD, "facts": {}, "entityName": "Fact receipt"}
        database.import_companyfacts(self.db, facts, receipt(facts, SECOND))
        missing = {"cik": OLD, "facts": {}}
        database.import_companyfacts(self.db, missing, receipt(missing, AFTER))
        self.assertEqual(self.issuer_name(), "Original")
        self.assertEqual(self.issuer_name(AFTER), "Fact receipt")

    def test_malformed_name_does_not_become_a_string_in_the_registry(self):
        data = {"cik": OLD, "name": None}
        with self.assertRaises(ValueError):
            database.import_submissions(self.db, data, receipt(data, SECOND))
        with self.assertRaises(ValueError):
            self.tickers(SECOND, None)
        self.assertEqual(self.issuer_name(AFTER), "Original")

    def test_updated_slot_labels_cannot_change_the_reviewed_ticker_or_venue(self):
        self.db.execute("UPDATE securities SET ticker='OTHER', exchange='Z' WHERE security_id=?",
                        (self.slot,))
        row = self.listing()
        self.assertEqual((row["ticker"], row["exchange"], row["cik"]), ("ABC", "N", OLD))

    def test_legacy_review_label_is_frozen_and_future_labels_are_withheld(self):
        for suffix, updated in [(33, "2026-12-01"), (44, AFTER)]:
            self.db.execute("INSERT INTO issuers VALUES (?, 'Earlier', NULL, NULL, ?)",
                            (str(suffix).zfill(10), updated))
        entities.migrate(self.db)
        for suffix in (33, 44):
            issuer = self.db.execute("SELECT entity_id FROM entity_issuer_links WHERE cik=?",
                                     (str(suffix).zfill(10),)).fetchone()[0]
            entities.link_instrument_issuer(self.db, instrument_id=self.instrument,
                                            issuer_entity_id=issuer, **EVIDENCE)
        self.db.execute("UPDATE issuers SET name='Later', updated_at=?", (AFTER,))
        entities.migrate(self.db)
        observed = {r["cik"]: r["issuer_name"] for r in
                    entities.resolve_instrument_issuers(self.db, self.instrument, **clocks(FIRST))}
        self.assertEqual(observed, {OLD: "Original", "0000000033": "Earlier", "0000000044": None})

    def test_legacy_review_with_only_a_slot_cannot_follow_later_changes(self):
        self.db.execute("INSERT INTO listing_snapshots VALUES ('legacy',?,'n','o','sec','','')",
                        (SECOND,))
        slot = self.db.execute("INSERT INTO securities(ticker,exchange,cik,security_type,classification,"
                               "last_seen_snapshot_id) VALUES ('XYZ','Z',?,'equity','review','legacy')",
                               (OLD,)).lastrowid
        args = dict(EVIDENCE, reviewed_at=SECOND)
        entities.assign_listing_identifier(self.db, scheme="FIGI", value="BBG000000033",
                                            scope="Z", security_id=slot, **args)
        self.db.execute("UPDATE securities SET cik=? WHERE security_id=?", (NEW, slot))
        row, = entities.resolve_listing_identifier(self.db, "FIGI", "BBG000000033", **clocks(SECOND))
        self.assertEqual(row["cik"], OLD)

    def test_older_read_only_assignments_keep_keys_without_inventing_labels(self):
        for table in ("listing_review_slots", "issuer_review_labels", "issuer_name_observations"):
            if self.db.execute("SELECT 1 FROM sqlite_master WHERE name=?", (table,)).fetchone():
                self.db.execute(f"ALTER TABLE {table} RENAME TO removed_{table}")
        self.db.execute("UPDATE issuers SET name='Future', updated_at=?", (AFTER,))
        self.db.execute("UPDATE securities SET cik=?", (NEW,))
        self.db.execute("PRAGMA query_only=ON")
        self.assertEqual(self.listing()["cik"], OLD)
        self.assertIsNone(self.issuer_name())
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "legacy.csv"
            export_snapshot(self.db, path, self.first)
            with path.open() as stream:
                self.assertEqual(next(csv.DictReader(stream))["issuer_name"], "")

    def test_substituted_issuer_bridge_does_not_redirect_a_reviewed_link(self):
        self.db.execute("INSERT INTO issuers VALUES ('0000000044', 'Other', NULL, NULL, ?)", (AFTER,))
        self.db.execute("UPDATE entity_issuer_links SET cik='0000000044' WHERE cik=?", (OLD,))
        self.assertEqual(entities.resolve_instrument_issuers(self.db, self.instrument, **clocks(FIRST)), [])


class RetainedDirectoryTests(unittest.TestCase):
    def test_all_dec19_public_labels_survive_controlled_current_row_substitutions(self):
        """Public report fields with synthetic assignments, no provider or live identity claim."""
        from research import directory_publication

        rows = json.loads(directory_publication.REFERENCE.read_text(encoding="utf-8"))
        self.assertEqual(directory_publication.directory_digest(rows), directory_publication.REFERENCE_DIGEST)
        names = {c: n for t, v, c, n, s in rows}
        observed = "2026-12-19T15:07:06.876145+00:00"
        db = sqlite3.connect(":memory:")
        self.addCleanup(db.close)
        db.row_factory = sqlite3.Row
        db.executescript(database.SCHEMA)
        data = {str(i): dict(cik_str=c, ticker=t, title=n) for i, (t, v, c, n, s) in enumerate(rows)}
        source = database.import_tickers(db, data, receipt(data, observed))["snapshot_id"]
        db.execute("INSERT INTO listing_snapshots VALUES ('original',?,'','',?,'','')", (observed, source))
        db.executemany("INSERT INTO listing_observations VALUES "
                       "('original',?,?,?,'','','sec_issuer','sec_ticker_association',?,'retained')",
                       [(t, v, n, c) for t, v, c, n, s in rows])
        database.sync_securities(db, "original")
        entities.migrate(db)
        evidence = dict(EVIDENCE, public_available_at=observed, first_known_at=observed, reviewed_at=observed)
        issuers, slots = {}, {}
        for cik, issuer in db.execute("SELECT cik,entity_id FROM entity_issuer_links"):
            inst = entities.create_instrument(db, instrument_type="other", reviewer="fixture", note="Control",
                                              evidence_url="https://example.org/control", created_at=observed)
            entities.link_instrument_issuer(db, instrument_id=inst, issuer_entity_id=issuer, **evidence)
            issuers[cik] = inst
        for key, ticker, venue, cik in db.execute("SELECT security_id,ticker,exchange,cik FROM securities"):
            entities.assign_listing_identifier(db, security_id=key, scheme="FIGI",
                                               value=f"FIXTURE{key}", scope=venue, **evidence)
            slots[key] = (ticker, venue, cik)
        self.assertEqual((len(issuers), len(slots)), (4471, 5819))
        db.execute("UPDATE issuers SET name='FUTURE NEGATIVE CONTROL',updated_at=?", (AFTER,))
        db.execute("UPDATE securities SET cik=CASE WHEN cik=? THEN ? ELSE ? END",
                   (rows[0][2], rows[1][2], rows[0][2]))
        db.execute("PRAGMA query_only=ON")
        for cik, inst in issuers.items():
            result, = entities.resolve_instrument_issuers(db, inst, **clocks(observed))
            self.assertEqual((result["cik"], result["issuer_name"]), (cik, names[cik]))
        for key, slot in slots.items():
            result, = entities.resolve_listing_identifier(db, "FIGI", f"FIXTURE{key}", **clocks(observed))
            self.assertEqual((result["ticker"], result["exchange"], result["cik"]), slot)
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "replay.csv"
            export_snapshot(db, path, source)
            with path.open() as stream:
                saved = sorted((r["ticker"], r["cik"], r["issuer_name"]) for r in csv.DictReader(stream))
            self.assertEqual(saved, sorted((t, c, n) for t, v, c, n, s in rows))
        self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])
