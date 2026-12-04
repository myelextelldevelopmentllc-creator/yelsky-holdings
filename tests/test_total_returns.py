"""Synthetic exact total-return acceptance; no provider requests."""
import hashlib
import json
import sqlite3
import unittest
from research.database import SCHEMA
from research import corporate_actions, price_vintages, price_reconstruction, total_returns


class TotalReturnTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        self.addCleanup(self.db.close)
        self.db.executescript(SCHEMA)
        self.db.execute("INSERT INTO listing_snapshots VALUES ('one','2026-01-01T00:00:00Z','n','o','sec','','')")
        self.db.execute("INSERT INTO securities(ticker,exchange,cik,security_type,classification,last_seen_snapshot_id) "
                        "VALUES ('AAA','NASDAQ',NULL,'equity','review','one')")
        self.security = self.db.execute("SELECT security_id FROM securities").fetchone()[0]
        self.db.execute("INSERT INTO prices VALUES (?,?,?,?,?,?,?)",
                        (self.security,"2026-01-02","legacy",100,None,"unadjusted","2026-01-03T00:00:00Z"))
        self.db.commit()
        for module in (corporate_actions,price_vintages,price_reconstruction,total_returns):
            module.migrate(self.db)
        self.pins = {day:self.close(day,amount) for day,amount in
                     (("2026-01-02","100"),("2026-01-09","60"))}
        self.coverage = dict(security_id=self.security,start_date="2026-01-02",end_date="2026-01-09",
            action_source="fixture-actions",complete=True,same_instrument=True,reviewer="fixture",
            rationale="Reviewed synthetic coverage",evidence_url="https://example.test/coverage",
            public_available_at="2026-01-10T00:00:00Z",first_known_at="2026-01-10T00:00:00Z",
            observed_at="2026-01-10T00:00:00Z",reviewed_at="2026-01-10T00:00:00Z")

    def close(self,day,amount,**changes):
        args = dict(security_id=self.security,source="fixture-prices",series_key="regular-close",
            record_id="close:"+day,revision_key="r1",price_date=day,currency="USD",
            close_at=day+"T16:00:00-05:00",raw_close=amount,policy="unadjusted",
            public_available_at=day+"T21:01:00Z",first_known_at=day+"T21:02:00Z",
            observed_at=day+"T21:02:00Z",evidence_url="https://example.test/price")
        return price_vintages.record_close(self.db,**(args | changes))

    def action(self,**changes):
        args = dict(security_id=self.security,action_type="split",effective_date="2026-01-05",
            ratio_numerator="2",ratio_denominator="1",public_available_at="2026-01-04T00:00:00Z",
            first_known_at="2026-01-04T00:00:00Z",observed_at="2026-01-04T00:00:00Z",
            reviewed_at="2026-01-04T00:00:00Z",source="fixture-actions",source_record_id="split",
            evidence_url="https://example.test/action",reviewer="fixture",review_note="Reviewed")
        return corporate_actions.record_observation(self.db,**(args | changes))

    def dividend(self,day,amount,**changes):
        return self.action(**(dict(action_type="cash_dividend",effective_date=None,ex_date=day,
            ratio_numerator=None,ratio_denominator=None,cash_amount=amount,currency="USD",
            source_record_id="dividend:"+day) | changes))

    def calculate(self,actions=(),**changes):
        args = dict(security_id=self.security,price_source="fixture-prices",series_key="regular-close",
            currency="USD",start_date="2026-01-02",end_date="2026-01-09",price_pins=self.pins,
            action_observation_ids=list(actions),coverage=self.coverage,
            as_of_public="2026-01-11T00:00:00Z",as_of_known="2026-01-11T00:00:00Z")
        return total_returns.reconstruct_total_return(self.db,**(args | changes))

    def counts(self):
        return tuple(self.db.execute("SELECT COUNT(*) FROM "+table).fetchone()[0]
                     for table in ("price_reconstruction_runs","total_return_runs"))

    def test_split_and_reinvestment_exact(self):
        split=self.action()
        dividend=self.dividend("2026-01-07","2")
        self.pins["2026-01-07"]=self.close("2026-01-07","50")
        run=self.calculate([split,dividend])
        self.assertEqual(run["split_adjusted_price_return"],{"numerator":"1","denominator":"5"})
        self.assertEqual(run["cash_inclusive_holding_period_return"],{"numerator":"6","denominator":"25"})
        self.assertEqual(run["gross_reinvested_total_return"],{"numerator":"31","denominator":"125"})
        self.assertEqual(run["ending_shares_per_initial_share"],{"numerator":"52","denominator":"25"})
        self.assertEqual(run["steps"][1]["reinvestment_price_observation_id"],self.pins["2026-01-07"])
        self.assertEqual(run,total_returns.get_run(self.db,run["run_id"]))
        self.assertEqual(run,self.calculate([dividend,split]))
        self.assertEqual(self.counts(),(1,1))
        self.assertEqual(tuple(self.db.execute("SELECT raw_close,adjusted_close FROM prices").fetchone()),(100,None))

    def test_compounding_and_end_date_dividend(self):
        split=self.action()
        first=self.dividend("2026-01-07","2")
        second=self.dividend("2026-01-09","3")
        self.pins["2026-01-07"]=self.close("2026-01-07","50")
        run=self.calculate([split,first,second])
        self.assertEqual(run["ending_shares_per_initial_share"],{"numerator":"273","denominator":"125"})
        self.assertEqual(run["gross_reinvested_total_return"],{"numerator":"194","denominator":"625"})
        self.assertEqual(run["steps"][-1]["reinvestment_price_observation_id"],self.pins["2026-01-09"])

    def test_missing_dividend_close_is_atomic(self):
        dividend=self.dividend("2026-01-07","2")
        with self.assertRaisesRegex(ValueError,"ex_date_price_pin_required"):
            self.calculate([dividend])
        self.assertEqual(self.counts(),(0,0))

    def test_wrong_series_and_late_price_pins(self):
        dividend=self.dividend("2026-01-07","2")
        self.pins["2026-01-07"]=self.close("2026-01-07","50",series_key="other")
        with self.assertRaisesRegex(ValueError,"pinned_close_unavailable"):
            self.calculate([dividend])
        self.pins["2026-01-07"]=self.close("2026-01-07","50",
            public_available_at="2026-01-12T00:00:00Z",first_known_at="2026-01-12T00:00:00Z",
            observed_at="2026-01-12T00:00:00Z")
        with self.assertRaisesRegex(ValueError,"pinned_close_unavailable"):
            self.calculate([dividend])
        self.assertEqual(self.counts(),(0,0))

    def test_action_set_and_coverage_fail_closed(self):
        split=self.action()
        with self.assertRaisesRegex(ValueError,"reviewed_action_set_mismatch"):
            self.calculate()
        with self.assertRaisesRegex(ValueError,"duplicate_action_pin"):
            self.calculate([split,split])
        with self.assertRaisesRegex(ValueError,"reviewed_coverage_required"):
            self.calculate([split],coverage=self.coverage | {"complete":False})
        self.assertEqual(self.counts(),(0,0))

    def test_revision_pins_preserve_historical_runs(self):
        old=self.calculate()
        new=self.close("2026-01-09","65",revision_key="r2",
            public_available_at="2026-01-12T00:00:00Z",first_known_at="2026-01-12T00:00:00Z",
            observed_at="2026-01-12T00:00:00Z")
        newpins=self.pins | {"2026-01-09":new}
        with self.assertRaisesRegex(ValueError,"pinned_close_unavailable"):
            self.calculate(price_pins=newpins)
        later=self.calculate(price_pins=newpins,as_of_public="2026-01-13T00:00:00Z",
            as_of_known="2026-01-13T00:00:00Z")
        self.assertNotEqual(old["run_id"],later["run_id"])
        self.assertEqual(old,total_returns.get_run(self.db,old["run_id"]))
        self.assertEqual(old,self.calculate())

    def test_coverage_must_follow_action_review(self):
        split=self.action(reviewed_at="2026-01-10T12:00:00Z")
        with self.assertRaisesRegex(ValueError,"coverage_review_precedes_action_review"):
            self.calculate([split])
        self.assertEqual(self.counts(),(0,0))

    def test_parent_envelope_tampering_fails_read_and_retry(self):
        run = self.calculate()
        parent_id = run["reconstruction_run_id"]
        self.db.execute("UPDATE price_reconstruction_runs SET method='invalid' WHERE run_id=?", (parent_id,))
        with self.assertRaisesRegex(ValueError, "run_envelope_integrity_failure"):
            price_reconstruction.get_run(self.db, parent_id)
        with self.assertRaisesRegex(ValueError, "run_envelope_integrity_failure"):
            total_returns.get_run(self.db, run["run_id"])
        with self.assertRaisesRegex(ValueError, "run_envelope_integrity_failure"):
            self.calculate()
        self.assertEqual(self.counts(), (1, 1))

    def test_child_envelope_tampering_fails_read_and_retry(self):
        run = self.calculate()
        self.db.execute("UPDATE total_return_runs SET method='invalid' WHERE run_id=?", (run["run_id"],))
        with self.assertRaisesRegex(ValueError, "total_return_envelope_integrity_failure"):
            total_returns.get_run(self.db, run["run_id"])
        with self.assertRaisesRegex(ValueError, "total_return_envelope_integrity_failure"):
            self.calculate()
        self.assertEqual(self.counts(), (1, 1))

    def test_child_foreign_key_redirect_to_valid_parent_fails(self):
        first = self.calculate()
        second = self.calculate(as_of_known="2026-01-12T00:00:00Z")
        self.db.execute("UPDATE total_return_runs SET reconstruction_run_id=? WHERE run_id=?",
                        (second["reconstruction_run_id"], first["run_id"]))
        with self.assertRaisesRegex(ValueError, "total_return_envelope_integrity_failure"):
            total_returns.get_run(self.db, first["run_id"])
        self.assertEqual(second, total_returns.get_run(self.db, second["run_id"]))

    def test_rehashed_child_with_wrong_parent_fails_lineage(self):
        first = self.calculate()
        second = self.calculate(as_of_known="2026-01-12T00:00:00Z")
        payload = {key: value for key, value in first.items() if key != "run_id"}
        payload["reconstruction_run_id"] = second["reconstruction_run_id"]
        serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
        forged_id = hashlib.sha256(serialized.encode()).hexdigest()
        self.db.execute("INSERT INTO total_return_runs VALUES (?,?,?,?,?)",
                        (forged_id, second["reconstruction_run_id"], self.security,
                         total_returns.METHOD, serialized))
        with self.assertRaisesRegex(ValueError, "total_return_parent_lineage_mismatch"):
            total_returns.get_run(self.db, forged_id)

    def test_missing_parent_with_foreign_keys_disabled_fails(self):
        run = self.calculate()
        self.db.commit()
        self.db.execute("PRAGMA foreign_keys=OFF")
        self.db.execute("DELETE FROM price_reconstruction_runs WHERE run_id=?",
                        (run["reconstruction_run_id"],))
        self.assertIsNone(price_reconstruction.get_run(self.db, run["reconstruction_run_id"]))
        with self.assertRaisesRegex(ValueError, "total_return_parent_missing"):
            total_returns.get_run(self.db, run["run_id"])

    def test_payload_corruption_fails_and_unknown_run_is_missing(self):
        run = self.calculate()
        self.assertIsNone(total_returns.get_run(self.db, "unknown"))
        self.db.execute("UPDATE price_reconstruction_runs SET payload_json='{}' WHERE run_id=?",
                        (run["reconstruction_run_id"],))
        with self.assertRaisesRegex(ValueError, "run_integrity_failure"):
            total_returns.get_run(self.db, run["run_id"])
        self.db.execute("UPDATE total_return_runs SET payload_json='{}' WHERE run_id=?", (run["run_id"],))
        with self.assertRaisesRegex(ValueError, "total_return_run_integrity_failure"):
            total_returns.get_run(self.db, run["run_id"])

    def _insert_rehashed_child(self, run, changes):
        payload = {key: value for key, value in run.items() if key != "run_id"}
        payload.update(changes)
        serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
        forged_id = hashlib.sha256(serialized.encode()).hexdigest()
        self.db.execute("INSERT INTO total_return_runs VALUES (?,?,?,?,?)",
                        (forged_id, run["reconstruction_run_id"], self.security,
                         total_returns.METHOD, serialized))
        return forged_id

    def test_rehashed_child_declared_price_scope_mismatch(self):
        run = self.calculate()
        for field, value in (("currency", "EUR"), ("price_source", "other"),
                             ("series_key", "different-series"), ("series_key", None)):
            with self.subTest(field=field, value=value):
                forged = self._insert_rehashed_child(run, {field: value})
                with self.assertRaisesRegex(ValueError, "total_return_price_scope_mismatch"):
                    total_returns.get_run(self.db, forged)
        self.assertEqual(run, total_returns.get_run(self.db, run["run_id"]))

    def test_rehashed_intermediate_observation_scope_mismatch(self):
        dividend = self.dividend("2026-01-07", "2")
        self.pins["2026-01-07"] = self.close("2026-01-07", "50")
        run = self.calculate([dividend])
        prices = run["price_observations"]
        self.assertEqual(len(prices), 3)
        for field, value in (("currency", "EUR"), ("source", "other"),
                             ("series_key", "different-series"), ("security_id", self.security + 1),
                             ("security_id", True)):
            with self.subTest(field=field, value=value):
                forged_prices = [prices[0], prices[1] | {field: value}, prices[2]]
                forged = self._insert_rehashed_child(run, {"price_observations": forged_prices})
                with self.assertRaisesRegex(ValueError, "total_return_price_scope_mismatch"):
                    total_returns.get_run(self.db, forged)
        self.assertEqual(run, total_returns.get_run(self.db, run["run_id"]))

    def test_rehashed_child_embedded_observation_digest_mismatch(self):
        dividend = self.dividend("2026-01-07", "2")
        self.pins["2026-01-07"] = self.close("2026-01-07", "50")
        run = self.calculate([dividend])
        prices = run["price_observations"]
        for field, value in (("raw_close", "51"), ("revision_key", "other"),
                             ("observation_id", "invalid")):
            with self.subTest(field=field):
                forged_prices = [prices[0], prices[1] | {field: value}, prices[2]]
                forged = self._insert_rehashed_child(run, {"price_observations": forged_prices})
                with self.assertRaisesRegex(ValueError, "total_return_price_observation_integrity_failure"):
                    total_returns.get_run(self.db, forged)
        self.assertEqual(run, total_returns.get_run(self.db, run["run_id"]))

    def test_sql_security_envelopes_fail_even_with_valid_foreign_key(self):
        run = self.calculate()
        self.db.execute("INSERT INTO securities(ticker,exchange,cik,security_type,classification,last_seen_snapshot_id) "
                        "VALUES ('BBB','NASDAQ',NULL,'equity','review','one')")
        other = self.db.execute("SELECT security_id FROM securities WHERE ticker='BBB'").fetchone()[0]
        self.db.execute("UPDATE total_return_runs SET security_id=? WHERE run_id=?", (other, run["run_id"]))
        with self.assertRaisesRegex(ValueError, "total_return_envelope_integrity_failure"):
            total_returns.get_run(self.db, run["run_id"])
        self.db.execute("UPDATE total_return_runs SET security_id=? WHERE run_id=?", (self.security, run["run_id"]))
        self.db.execute("UPDATE price_reconstruction_runs SET security_id=? WHERE run_id=?",
                        (other, run["reconstruction_run_id"]))
        with self.assertRaisesRegex(ValueError, "run_envelope_integrity_failure"):
            price_reconstruction.get_run(self.db, run["reconstruction_run_id"])
        with self.assertRaisesRegex(ValueError, "run_envelope_integrity_failure"):
            total_returns.get_run(self.db, run["run_id"])
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def _dividend_run(self):
        split = self.action()
        dividend = self.dividend("2026-01-07", "2")
        self.pins["2026-01-07"] = self.close("2026-01-07", "50")
        return self.calculate([split, dividend])

    def test_replay_rejects_rehashed_false_returns_steps_and_flags(self):
        run = self._dividend_run()
        self.assertEqual(run["gross_reinvested_total_return"], {"numerator":"31","denominator":"125"})
        for changes in (
            {"gross_reinvested_total_return": {"numerator":"99","denominator":"1"}},
            {"ending_value_per_initial_share": {"numerator":"0","denominator":"1"}},
            {"steps": []}, {"executable_cash_flow": True}, {"executable_cash_flow": 0},
            {"dividend_reinvestment": False}, {"reinvestment_convention": "invented"},
        ):
            with self.subTest(changes=changes):
                forged = self._insert_rehashed_child(run, changes)
                with self.assertRaisesRegex(ValueError, "total_return_replay_integrity_failure"):
                    total_returns.get_run(self.db, forged)

    def test_replay_rejects_missing_duplicate_and_extra_close_dates(self):
        run = self._dividend_run()
        a, b, c = run["price_observations"]
        extra_id = self.close("2026-01-08", "55")
        extra = dict(self.db.execute("SELECT * FROM raw_close_observations WHERE observation_id=?",
                                    (extra_id,)).fetchone())
        for prices in ([a,c], [a,b,b,c], [a,b,extra,c]):
            with self.subTest(length=len(prices)):
                forged = self._insert_rehashed_child(run, {"price_observations": prices})
                with self.assertRaisesRegex(ValueError, "total_return_replay_integrity_failure"):
                    total_returns.get_run(self.db, forged)

    def test_replay_rejects_fabricated_rehashed_intermediate_close(self):
        run = self._dividend_run()
        a, b, c = run["price_observations"]
        fake = {key: value for key, value in b.items() if key != "observation_id"}
        fake["raw_close"] = "1"
        fake["observation_id"] = hashlib.sha256(json.dumps(fake, sort_keys=True,
            separators=(",", ":"), ensure_ascii=True).encode()).hexdigest()
        forged = self._insert_rehashed_child(run, {"price_observations": [a,fake,c]})
        with self.assertRaisesRegex(ValueError, "total_return_replay_integrity_failure"):
            total_returns.get_run(self.db, forged)

    def test_replay_rejects_retained_but_ineligible_revision(self):
        run = self._dividend_run()
        late_id = self.close("2026-01-07", "49", revision_key="r2",
            public_available_at="2026-01-12T00:00:00Z", first_known_at="2026-01-12T00:00:00Z",
            observed_at="2026-01-12T00:00:00Z")
        late = dict(self.db.execute("SELECT * FROM raw_close_observations WHERE observation_id=?",
                                   (late_id,)).fetchone())
        a, b, c = run["price_observations"]
        forged = self._insert_rehashed_child(run, {"price_observations": [a,late,c]})
        with self.assertRaisesRegex(ValueError, "total_return_replay_integrity_failure"):
            total_returns.get_run(self.db, forged)
        self.assertEqual(run, total_returns.get_run(self.db, run["run_id"]))

    def test_retained_import_with_false_utc_index_is_ineligible(self):
        run = self._dividend_run()
        late_id = self.close("2026-01-07", "49", revision_key="r2",
            public_available_at="2026-01-12T00:00:00Z", first_known_at="2026-01-12T00:00:00Z",
            observed_at="2026-01-12T00:00:00Z")
        imported = dict(self.db.execute("SELECT * FROM raw_close_observations WHERE observation_id=?",
                                       (late_id,)).fetchone())
        imported.pop("observation_id")
        imported["revision_key"] = "invalid-import"
        a, b, c = run["price_observations"]
        for key in ("public_utc", "known_utc", "observed_utc"):
            imported[key] = b[key]
        imported["observation_id"] = hashlib.sha256(json.dumps(imported, sort_keys=True,
            separators=(",", ":"), ensure_ascii=True).encode()).hexdigest()
        self.db.execute("INSERT INTO raw_close_observations (" + ",".join(imported) + ") VALUES ("
                        + ",".join("?" for _ in imported) + ")", tuple(imported.values()))
        forged = self._insert_rehashed_child(run, {"price_observations": [a,imported,c]})
        with self.assertRaisesRegex(ValueError, "total_return_replay_integrity_failure"):
            total_returns.get_run(self.db, forged)
        with self.assertRaisesRegex(ValueError, "pinned_close_temporal_integrity_failure"):
            self.calculate([r["observation_id"] for r in run["action_observations"]],
                price_pins=self.pins | {"2026-01-07": imported["observation_id"]})
        self.assertEqual(run, total_returns.get_run(self.db, run["run_id"]))

    def test_imported_close_metadata_must_match_writer_contract(self):
        run = self._dividend_run()
        actions = [a["observation_id"] for a in run["action_observations"]]
        a, b, c = run["price_observations"]
        changes = ({"revision_key": " "}, {"revision_key": "r\n3"},
                   {"revision_key": "bad-digest", "source_payload_sha256": "not-a-sha256"},
                   {"revision_key": "uppercase", "source_payload_sha256": "A" * 64},
                   {"revision_key": "empty-digest", "source_payload_sha256": ""})
        for change in changes:
            with self.subTest(change=change):
                with self.assertRaises(ValueError):
                    self.close("2026-01-07", "50", **change)
                imported = {key: value for key, value in b.items() if key != "observation_id"}
                imported.update(change)
                imported["observation_id"] = hashlib.sha256(json.dumps(imported, sort_keys=True,
                    separators=(",", ":"), ensure_ascii=True).encode()).hexdigest()
                self.db.execute("INSERT INTO raw_close_observations (" + ",".join(imported)
                    + ") VALUES (" + ",".join("?" for _ in imported) + ")", tuple(imported.values()))
                before = self.counts()
                with self.assertRaisesRegex(ValueError, "pinned_close_metadata_integrity_failure"):
                    self.calculate(actions, price_pins=self.pins | {"2026-01-07": imported["observation_id"]})
                self.assertEqual(self.counts(), before)
                steps = [run["steps"][0], run["steps"][1] | {
                    "reinvestment_price_observation_id": imported["observation_id"]}]
                forged = self._insert_rehashed_child(run,
                    {"price_observations": [a, imported, c], "steps": steps})
                with self.assertRaisesRegex(ValueError, "total_return_replay_integrity_failure"):
                    total_returns.get_run(self.db, forged)
                self.assertEqual(run, total_returns.get_run(self.db, run["run_id"]))

    def test_imported_close_observation_id_checked_before_persistence(self):
        run = self._dividend_run()
        a, b, c = run["price_observations"]
        imported = b | {"observation_id": "f" * 64, "revision_key": "unbound-id"}
        self.db.execute("INSERT INTO raw_close_observations (" + ",".join(imported)
            + ") VALUES (" + ",".join("?" for _ in imported) + ")", tuple(imported.values()))
        actions = [a["observation_id"] for a in run["action_observations"]]
        statements = []
        self.db.set_trace_callback(statements.append)
        try:
            with self.assertRaisesRegex(ValueError, "total_return_price_observation_integrity_failure"):
                self.calculate(actions, price_pins=self.pins | {"2026-01-07": imported["observation_id"]})
        finally:
            self.db.set_trace_callback(None)
        self.assertFalse(any("INSERT INTO price_reconstruction_runs" in sql or
                             "INSERT INTO total_return_runs" in sql for sql in statements))
        self.assertEqual(self.counts(), (1, 1))
        self.assertEqual(run, total_returns.get_run(self.db, run["run_id"]))

    def test_valid_optional_source_digest_preserves_replay(self):
        run = self._dividend_run()
        actions = [a["observation_id"] for a in run["action_observations"]]
        self.assertIsNone(run["price_observations"][1]["source_payload_sha256"])
        revised_pin = self.close("2026-01-07", "50", revision_key="r2", source_payload_sha256="a" * 64)
        revised = self.calculate(actions, price_pins=self.pins | {"2026-01-07": revised_pin})
        self.assertEqual(revised["price_observations"][1]["source_payload_sha256"], "a" * 64)
        self.assertEqual(revised["gross_reinvested_total_return"], run["gross_reinvested_total_return"])
        self.assertNotEqual(revised["run_id"], run["run_id"])
        self.assertEqual(revised, total_returns.get_run(self.db, revised["run_id"]))
        self.assertEqual(run, total_returns.get_run(self.db, run["run_id"]))

    def test_corrupted_action_identity_rejected_on_write_and_replay(self):
        run = self._dividend_run()
        split = run["action_observations"][0]
        for key, changed in (("ratio_numerator", "3"), ("effective_date", "2026-01-01"),
                             ("source_record_id", "wrong"), ("revision_key", "wrong"),
                             ("action_id", "wrong"), ("review_note", "changed")):
            with self.subTest(key=key):
                self.db.execute("SAVEPOINT corrupt_action")
                try:
                    self.db.execute("UPDATE corporate_action_observations SET " + key +
                                    "=? WHERE observation_id=?", (changed, split["observation_id"]))
                    with self.assertRaisesRegex(ValueError, "action_observation_integrity_failure"):
                        self.calculate([a["observation_id"] for a in run["action_observations"]])
                    with self.assertRaisesRegex(ValueError, "run_replay_integrity_failure"):
                        total_returns.get_run(self.db, run["run_id"])
                finally:
                    self.db.execute("ROLLBACK TO corrupt_action")
                    self.db.execute("RELEASE corrupt_action")
        self.assertEqual(run, total_returns.get_run(self.db, run["run_id"]))
        self.assertEqual(self.counts(), (1, 1))

    def test_parent_replay_rejects_rehashed_arithmetic(self):
        run = self._dividend_run()
        parent = price_reconstruction.get_run(self.db, run["reconstruction_run_id"])
        payload = {key:value for key,value in parent.items() if key != "run_id"}
        payload["cash_inclusive_holding_period_return"] = {"numerator":"99","denominator":"1"}
        serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
        forged = hashlib.sha256(serialized.encode()).hexdigest()
        self.db.execute("INSERT INTO price_reconstruction_runs VALUES (?,?,?,?)",
                        (forged, self.security, price_reconstruction.METHOD, serialized))
        with self.assertRaisesRegex(ValueError, "run_replay_integrity_failure"):
            price_reconstruction.get_run(self.db, forged)

    def test_replay_read_only_and_idempotent_with_later_action_revision(self):
        run = self._dividend_run()
        self.action(ratio_numerator="3", public_available_at="2026-01-12T00:00:00Z",
            first_known_at="2026-01-12T00:00:00Z", observed_at="2026-01-12T00:00:00Z",
            reviewed_at="2026-01-12T00:00:00Z")
        self.db.commit()
        before = self.db.total_changes
        self.db.execute("PRAGMA query_only=ON")
        self.assertEqual(run, total_returns.get_run(self.db, run["run_id"]))
        self.assertEqual(self.db.total_changes, before)
        self.db.execute("PRAGMA query_only=OFF")
        self.assertEqual(run, self.calculate([a["observation_id"] for a in run["action_observations"]]))
        self.assertEqual(self.counts(), (1,1))

    def test_scoped_rollback_and_reapply(self):
        self.calculate()
        self.db.commit()
        self.db.execute("CREATE TABLE caller_owned(value TEXT)")
        self.db.execute("INSERT INTO caller_owned VALUES ('keep')")
        self.assertEqual(total_returns.migrate(self.db),1)
        total_returns.rollback(self.db)
        total_returns.rollback(self.db)
        self.assertEqual(self.db.execute("SELECT value FROM caller_owned").fetchone()[0],"keep")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM price_reconstruction_runs").fetchone()[0],1)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM raw_close_observations").fetchone()[0],2)
        self.assertEqual(total_returns.migrate(self.db),0)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(),[])


if __name__ == "__main__":
    unittest.main()
