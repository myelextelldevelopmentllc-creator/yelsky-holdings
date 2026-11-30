"""Synthetic historical adjustment and return acceptance cases."""
import sqlite3
import unittest
from research.database import SCHEMA
from research import corporate_actions, price_reconstruction as pr


class ReconstructionTests(unittest.TestCase):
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
        corporate_actions.migrate(self.db)
        pr.migrate(self.db)
        self.start = self.price("2026-01-02", "100")
        self.end = self.price("2026-01-09", "55")
        self.coverage = dict(security_id=self.security, start_date="2026-01-02",
            end_date="2026-01-09", action_source="fixture-actions", complete=True,
            same_instrument=True, reviewer="fixture-reviewer", rationale="Reviewed complete synthetic interval",
            evidence_url="https://example.test/coverage", public_available_at="2026-01-10T00:00:00Z",
            first_known_at="2026-01-10T00:00:00Z", observed_at="2026-01-10T00:00:00Z",
            reviewed_at="2026-01-10T00:00:00Z")

    def price(self, day, value):
        return dict(security_id=self.security, source="fixture-prices", record_id="close:"+day,
            currency="USD", price_date=day, close_at=day+"T16:00:00-05:00", raw_close=value,
            policy="unadjusted", public_available_at=day+"T21:01:00Z",
            first_known_at=day+"T21:02:00Z", observed_at=day+"T21:02:00Z",
            evidence_url="https://example.test/price")

    def action(self, **changes):
        args = dict(security_id=self.security, action_type="split", effective_date="2026-01-05",
            ratio_numerator="2", ratio_denominator="1", public_available_at="2026-01-04T00:00:00Z",
            first_known_at="2026-01-04T00:00:00Z", observed_at="2026-01-04T00:00:00Z",
            reviewed_at="2026-01-04T00:00:00Z", source="fixture-actions", source_record_id="split",
            evidence_url="https://example.test/action", reviewer="fixture", review_note="Reviewed")
        return corporate_actions.record_observation(self.db, **(args | changes))

    def dividend(self, **changes):
        return self.action(**(dict(action_type="cash_dividend", effective_date=None, ex_date="2026-01-07",
            ratio_numerator=None, ratio_denominator=None, cash_amount="1", currency="USD",
            source_record_id="dividend") | changes))

    def run_interval(self, **changes):
        return pr.reconstruct(self.db, **(dict(security_id=self.security, start_price=self.start,
            end_price=self.end, coverage=self.coverage, as_of_public="2026-01-11T00:00:00Z",
            as_of_known="2026-01-11T00:00:00Z") | changes))

    def test_split_and_cash_return_exact_and_reproducible(self):
        split = self.action()
        dividend = self.dividend()
        result = self.run_interval()
        self.assertEqual(result["start_close_split_adjusted_to_end_basis"], {"numerator":"50","denominator":"1"})
        self.assertEqual(result["split_adjusted_price_return"], {"numerator":"1","denominator":"10"})
        self.assertEqual(result["cash_inclusive_holding_period_return"], {"numerator":"3","denominator":"25"})
        self.assertEqual(result["cash_entitlements_per_initial_share"], {"numerator":"2","denominator":"1"})
        self.assertEqual([a["observation_id"] for a in result["actions"]], [split, dividend])
        self.assertFalse(result["dividend_reinvestment"])
        self.assertEqual(self.run_interval(), result)
        self.assertEqual(pr.get_run(self.db, result["run_id"]), result)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM price_reconstruction_runs").fetchone()[0], 1)
        self.assertEqual(tuple(self.db.execute("SELECT raw_close,adjusted_close FROM prices").fetchone()), (100,None))

    def test_reverse_split_and_interval_boundary(self):
        self.action(ratio_numerator="1", ratio_denominator="3")
        self.action(source_record_id="prior", effective_date="2026-01-02")
        result = self.run_interval(end_price=self.end | {"raw_close":"300"})
        self.assertEqual(result["split_adjusted_price_return"], {"numerator":"0","denominator":"1"})
        self.assertEqual(len(result["actions"]), 1)

    def test_coverage_and_prices_fail_closed(self):
        for changes in (
            {"coverage":self.coverage | {"complete":False}},
            {"coverage":self.coverage | {"same_instrument":False}},
            {"end_price":self.end | {"policy":"split_adjusted"}},
            {"end_price":self.end | {"currency":"EUR"}},
            {"as_of_known":"2026-01-09T22:00:00Z"},
            {"as_of_public":"2026-01-09T22:00:00Z"},
        ):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.run_interval(**changes)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM price_reconstruction_runs").fetchone()[0],0)

    def test_late_revision_does_not_rewrite_saved_run(self):
        self.action()
        old = self.run_interval()
        self.action(ratio_numerator="3", public_available_at="2026-01-12T00:00:00Z",
            first_known_at="2026-01-12T00:00:00Z", observed_at="2026-01-12T00:00:00Z",
            reviewed_at="2026-01-12T00:00:00Z")
        self.assertEqual(self.run_interval(), old)
        with self.assertRaisesRegex(ValueError,"action_revision_ambiguous"):
            self.run_interval(as_of_public="2026-01-13T00:00:00Z", as_of_known="2026-01-13T00:00:00Z")
        self.assertEqual(pr.get_run(self.db,old["run_id"]),old)

    def test_unsupported_and_same_day_actions(self):
        self.action()
        self.dividend(ex_date="2026-01-05")
        with self.assertRaisesRegex(ValueError,"same_day_actions_ambiguous"):
            self.run_interval()

    def test_merger_unsupported(self):
        self.action(action_type="merger")
        with self.assertRaisesRegex(ValueError,"unsupported_action"):
            self.run_interval()

    def test_currency_and_unknown_date(self):
        self.dividend(currency="EUR")
        with self.assertRaisesRegex(ValueError,"dividend_currency_mismatch"):
            self.run_interval()
        self.action(source_record_id="unknown",effective_date=None)
        with self.assertRaisesRegex(ValueError,"action_date_unknown"):
            self.run_interval()

    def test_explicit_empty_coverage_and_rollback(self):
        self.assertEqual(self.run_interval()["actions"],[])
        self.db.commit()
        self.db.execute("CREATE TABLE caller_owned(value TEXT)")
        self.db.execute("INSERT INTO caller_owned VALUES ('keep')")
        pr.migrate(self.db)
        pr.rollback(self.db)
        pr.rollback(self.db)
        self.assertEqual(self.db.execute("SELECT value FROM caller_owned").fetchone()[0],"keep")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM prices").fetchone()[0],1)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM corporate_action_observations").fetchone()[0],0)
        pr.migrate(self.db)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM price_reconstruction_runs").fetchone()[0],0)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(),[])


if __name__ == "__main__":
    unittest.main()
