"""Synthetic raw close vintage, cutoff and migration acceptance tests."""
import sqlite3
import unittest

from research.database import SCHEMA
from research import price_vintages as pv, price_reconstruction as pr, corporate_actions


class PriceVintageTests(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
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
        pv.migrate(self.db)
        self.common = dict(security_id=self.security,source="fixture",series_key="regular-close",
            record_id="close-1",revision_key="r1",price_date="2026-01-02",currency="USD",
            close_at="2026-01-02T16:00:00-05:00",raw_close="100.000",policy="unadjusted",
            public_available_at="2026-01-02T21:00:00.1Z",
            first_known_at="2026-01-02T21:00:00.2Z",observed_at="2026-01-02T21:00:00.3Z",
            evidence_url="https://example.test/close",source_payload_sha256="a"*64)
        self.query = {k:self.common[k] for k in ("security_id","source","series_key","price_date","currency")}
        self.query.update(as_of_public="2026-01-03T00:00:00Z",as_of_known="2026-01-03T00:00:00Z")

    def record(self,**changes):
        return pv.record_close(self.db,**(self.common | changes))

    def resolve(self,**changes):
        return pv.resolve_close(self.db,**(self.query | changes))

    def test_replay_and_original_input_preservation(self):
        first = self.record()
        self.assertEqual(self.record(),first)
        result = self.resolve()
        self.assertEqual(result["status"],"resolved")
        row = result["observation"]
        self.assertEqual(row["raw_close"],"100.000")
        self.assertEqual(row["close_at"],self.common["close_at"])
        self.assertEqual(row["public_available_at"],self.common["public_available_at"])
        self.assertEqual(row["source_payload_sha256"],"a"*64)
        self.assertEqual(pv.migrate(self.db),1)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM prices").fetchone()[0],1)

    def test_precise_independent_cutoffs(self):
        self.record()
        self.assertEqual(self.resolve(as_of_public="2026-01-02T21:00:00Z")["status"],"missing")
        self.assertEqual(self.resolve(as_of_known="2026-01-02T21:00:00.2Z")["status"],"missing")
        result=self.resolve(as_of_public="2026-01-02T16:00:00.1-05:00",
                            as_of_known="2026-01-02T21:00:00.3Z")
        self.assertEqual(result["status"],"resolved")

    def test_revision_conflict_and_explicit_asof_pin(self):
        first=self.record()
        with self.assertRaisesRegex(ValueError,"revision_content_conflict"):
            self.record(raw_close="101")
        second=self.record(revision_key="r2",raw_close="101",
            public_available_at="2026-01-04T00:00:00Z",first_known_at="2026-01-04T00:01:00Z",
            observed_at="2026-01-04T00:02:00Z")
        self.assertEqual(self.resolve()["observation"]["observation_id"],first)
        self.assertEqual(self.resolve(observation_id=second)["status"],"missing")
        late=dict(as_of_public="2026-01-05T00:00:00Z",as_of_known="2026-01-05T00:00:00Z")
        self.assertEqual(self.resolve(**late)["status"],"ambiguous")
        self.assertEqual(self.resolve(observation_id=second,**late)["observation"]["raw_close"],"101")
        self.assertEqual(self.resolve(observation_id=first,**late)["observation"]["raw_close"],"100.000")

    def test_no_fallback_and_no_cross_series_selection(self):
        self.record()
        for changes in ({"source":"other"},{"series_key":"extended"},{"currency":"EUR"},
                        {"price_date":"2026-01-03"}):
            self.assertEqual(self.resolve(**changes)["status"],"missing")
        other=self.record(series_key="extended")
        self.assertEqual(self.resolve(observation_id=other)["status"],"missing")

    def test_validation(self):
        for changes in ({"policy":"split_adjusted"},{"raw_close":1.0},{"raw_close":"0"},
                        {"raw_close":"NaN"},{"raw_close":"1e99999"},{"currency":"usd"},
                        {"security_id":999},{"security_id":True},{"close_at":"2026-01-02"},
                        {"price_date":"2026-01-03"},{"public_available_at":"2026-01-02T20:00:00Z"},
                        {"first_known_at":"2026-01-02T20:00:00Z"},{"evidence_url":"https://"},
                        {"source_payload_sha256":"bad"}):
            with self.subTest(changes=changes),self.assertRaises(ValueError):
                self.record(**changes)
        self.assertEqual(pv.migrate(self.db),0)

    def test_sql_mutation_guards_and_scoped_rollback(self):
        self.record()
        for sql in ("UPDATE raw_close_observations SET raw_close='2'",
                    "DELETE FROM raw_close_observations",
                    "INSERT OR REPLACE INTO raw_close_observations SELECT * FROM raw_close_observations"):
            with self.assertRaisesRegex(sqlite3.IntegrityError,"raw_close_append_only"):
                self.db.execute(sql)
        self.db.commit()
        self.db.execute("CREATE TABLE caller_owned(value TEXT)")
        self.db.execute("INSERT INTO caller_owned VALUES ('keep')")
        pv.rollback(self.db)
        pv.rollback(self.db)
        self.assertEqual(self.db.execute("SELECT value FROM caller_owned").fetchone()[0],"keep")
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM prices").fetchone()[0],1)
        self.assertEqual(pv.migrate(self.db),0)
        self.assertEqual(self.db.execute("PRAGMA foreign_key_check").fetchall(),[])

    def test_adapter_works_with_existing_reconstruction(self):
        self.record()
        start=pv.reconstruction_price(self.resolve()["observation"])
        self.record(price_date="2026-01-09",record_id="close-2",raw_close="110",
            close_at="2026-01-09T16:00:00-05:00",public_available_at="2026-01-09T21:01:00Z",
            first_known_at="2026-01-09T21:02:00Z",observed_at="2026-01-09T21:02:00Z")
        cuts=dict(as_of_public="2026-01-11T00:00:00Z",as_of_known="2026-01-11T00:00:00Z")
        end=pv.reconstruction_price(self.resolve(price_date="2026-01-09",**cuts)["observation"])
        corporate_actions.migrate(self.db)
        pr.migrate(self.db)
        coverage=dict(security_id=self.security,start_date="2026-01-02",end_date="2026-01-09",
            action_source="fixture",complete=True,same_instrument=True,reviewer="fixture",
            rationale="Synthetic coverage",evidence_url="https://example.test/coverage",
            public_available_at="2026-01-10T00:00:00Z",first_known_at="2026-01-10T00:00:00Z",
            observed_at="2026-01-10T00:00:00Z",reviewed_at="2026-01-10T00:00:00Z")
        result=pr.reconstruct(self.db,security_id=self.security,start_price=start,end_price=end,coverage=coverage,**cuts)
        self.assertEqual(result["split_adjusted_price_return"],{"numerator":"1","denominator":"10"})
        self.assertEqual(result["start_price"]["raw_close"],"100.000")


if __name__ == "__main__":
    unittest.main()
