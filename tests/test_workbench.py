"""The score, source and Excel artifacts must remain reproducible and reviewable."""
import csv
import json
import tempfile
import unittest
import zipfile
from pathlib import Path

from research.database import connect, import_companyfacts, import_submissions, import_tickers
from research.bulk import import_bulk
from research.listings import build_universe
from research.model import build_model
from research.prices import import_price_csv
from research.report import build_report
from research.screening import calculate_factors, classify_business, load_config, run_screens

from test_pipeline import TICKERS, SUBMISSIONS, meta
from test_research import fixture_facts


class WorkbenchTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.db = connect(self.root / "research.sqlite3")
        import_tickers(self.db, TICKERS, meta(TICKERS))
        import_submissions(self.db, SUBMISSIONS, meta(SUBMISSIONS))
        facts = fixture_facts()
        import_companyfacts(self.db, facts, meta(facts))
        nasdaq, other = self.root / "nasdaq.txt", self.root / "other.txt"
        nasdaq.write_text("Symbol|Security Name|Test Issue|ETF\nAAPL|Apple Inc. Common Stock|N|N\n"
                          "File Creation Time: 1115202612:00|||\n")
        other.write_text("ACT Symbol|Security Name|Exchange|ETF|Test Issue\n"
                         "MSFT|Microsoft Common Stock|N|N|N\n"
                         "File Creation Time: 1115202612:00||||\n")
        self.snapshot = build_universe(self.db, nasdaq, other, self.root / "universe.csv")["snapshot_id"]

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_categories_and_missing_values_are_not_zeroes(self):
        for sic, name, revenue, expected in [
            ("6021", "Test Bank", 10, "bank_or_broker"),
            ("6311", "Test Insurance", 10, "insurer"),
            ("6798", "Test REIT", 10, "reit"),
            ("2834", "Test Biotech", None, "pre_revenue_biotech"),
        ]:
            self.assertEqual(classify_business(sic, name, revenue), expected)
        self.assertNotIn("roic_estimate", calculate_factors({"values": {"revenue": 10},
                                                              "prior": {}, "history": []}))
        bad = self.root / "bad.json"
        bad.write_text(json.dumps({"min_peers": 5, "strategies": {"quality": {
            "min_weight_coverage": 1, "weights": {"operating_margin": 1.1}}}}))
        with self.assertRaises(ValueError):
            load_config(bad)

    def test_percentile_run_records_factors_rank_and_report(self):
        for number, margin in enumerate((.05, .10, .15, .20, .25), 1):
            cik, ticker = f"{1000000 + number:010d}", f"ZZ{number}"
            submissions = dict(SUBMISSIONS, cik=cik, name="Example Operating Co", tickers=[ticker])
            import_submissions(self.db, submissions, meta(submissions))
            facts = fixture_facts()
            facts["cik"] = int(cik)
            facts["facts"]["us-gaap"]["OperatingIncomeLoss"]["units"]["USD"][1]["val"] = 120 * margin
            import_companyfacts(self.db, facts, meta(facts))
            source = self.db.execute("SELECT source_sha256 FROM filings WHERE cik=? LIMIT 1",
                                     (cik,)).fetchone()[0]
            with self.db:
                self.db.execute("INSERT INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)",
                                (self.snapshot, ticker, "NASDAQ", "Example Common Stock", "N", "N",
                                 "candidate_common", "test", cik, "nasdaqlisted.txt"))
                self.db.execute("INSERT INTO filings VALUES(?,?,?,?,?,?,?,?)",
                                (cik, f"event-{cik}", "8-K", f"2026-11-{number + 1:02d}",
                                 f"2026-11-{number:02d}", None, "current.htm", source))
        config = self.root / "config.json"
        config.write_text(json.dumps({
            "min_peers": 5,
            "strategies": {
                "quality": {"description": "Quality", "min_weight_coverage": 1,
                            "weights": {"operating_margin": 1}},
                "garp": {"description": "Growth at a reasonable price", "min_weight_coverage": 1,
                         "weights": {"revenue_growth_1y": .5, "fcf_yield": .5}},
                "event_driven": {"description": "Recent SEC catalyst filings", "scope": "all",
                                 "min_weight_coverage": 1, "weights": {"event_recency": 1}},
            },
        }))
        result = run_screens(self.db, config, "2026-11-15", self.root / "screens.csv")
        run = result["runs"][0]
        self.assertEqual((run["candidates"], run["scored"]), (7, 6))
        self.assertEqual([item["strategy"] for item in result["runs"]],
                         ["quality", "garp", "event_driven"])
        event_run = result["runs"][2]
        self.assertEqual(event_run["scored"], 5)
        self.assertEqual(self.db.execute("SELECT count(*) FROM factor_values WHERE run_id=?",
                                         (run["run_id"],)).fetchone()[0] > 6, True)
        ranked = self.db.execute("SELECT s.ticker,r.score,r.rank FROM screen_results r "
                                 "JOIN securities s USING(security_id) WHERE r.run_id=? "
                                 "AND r.rank IS NOT NULL ORDER BY r.rank", (run["run_id"],)).fetchall()
        self.assertEqual((ranked[0]["ticker"], ranked[0]["rank"]), ("ZZ5", 1))
        self.assertTrue(all(0 <= item["score"] <= 100 for item in ranked))
        output = self.root / "dashboard.html"
        report = build_report(self.db, output, "2026-11-15")
        self.assertEqual(report["score_method"]["quality"], "percentile")
        self.assertEqual(report["score_method"]["garp"], "percentile")
        self.assertEqual(report["score_method"]["event_driven"], "percentile")
        self.assertEqual(report["screened_counts"]["event_driven"], 5)
        self.assertIn(run["run_id"], output.read_text())
        self.assertIn("event_driven", output.read_text())
        self.assertIn("event-", output.read_text())
        with (self.root / "screens_quality.csv").open() as file:
            self.assertEqual(len(list(csv.DictReader(file))), 7)

    def test_price_csv_validation_and_excel_model(self):
        path = self.root / "stooq_pilot.csv"
        path.write_text("Date,Close\n2026-11-12,100.2\n2026-11-13,101.3\n")
        result = import_price_csv(self.db, path, source="Stooq user export - rights to verify",
                                  policy="unknown", ticker="AAPL")
        self.assertEqual(result["rows"], 2)
        self.assertEqual(self.db.execute("SELECT count(*) FROM prices").fetchone()[0], 2)
        path.write_text("Date,Close\n2026-11-12,100.2\n2026-11-13,nan\n")
        with self.assertRaises(ValueError):
            import_price_csv(self.db, path, source="pilot", policy="unknown", ticker="AAPL")
        self.assertEqual(self.db.execute("SELECT count(*) FROM prices").fetchone()[0], 2)
        overrides = self.root / "assumptions.json"
        overrides.write_text(json.dumps({"revenue_growth": .07, "discount_rate": .11,
                                         "terminal_growth": .02, "shares": 50, "years": 3}))
        self.db.execute("UPDATE listing_snapshots SET created_at='2026-11-15T17:00:00Z'")
        model = self.root / "aapl.xlsx"
        self.assertEqual(build_model(self.db, "AAPL", "2026-11-15", model, overrides)["ticker"], "AAPL")
        from openpyxl import load_workbook
        wb = load_workbook(model)
        self.assertEqual(wb["Assumptions"]["B2"].value, .07)
        self.assertEqual(wb["Assumptions"]["B11"].value, 10.0)
        self.assertAlmostEqual(wb["Assumptions"]["B12"].value, 23 / 120)
        self.assertEqual(wb["Forecast"]["E6"].value, "=E5*Assumptions!$B$5")
        self.assertEqual(wb["Forecast"]["E9"].value, "=E2*Assumptions!$B$12")
        self.assertEqual(wb["Valuation"]["B9"].value,
                         '=IF(ISNUMBER(B7),IF(B8>0,B7/B8,"Enter shares"),"Enter net debt")')
        self.assertIn("Assumptions!B11", wb["Valuation"]["B10"].value)
        self.assertEqual(wb["Sources"]["F2"].value, "accession-2026")
        overrides.write_text(json.dumps({"discount_rate": .01, "terminal_growth": .02}))
        with self.assertRaises(ValueError):
            build_model(self.db, "AAPL", "2026-11-15", model, overrides)

    def test_selective_nightly_sec_zip_import(self):
        submissions_path = self.root / "submissions.zip"
        facts_path = self.root / "companyfacts.zip"
        with zipfile.ZipFile(submissions_path, "w") as archive:
            archive.writestr("submissions/CIK0000320193.json", json.dumps(SUBMISSIONS))
        with zipfile.ZipFile(facts_path, "w") as archive:
            archive.writestr("CIK0000320193.json", json.dumps(fixture_facts()))
        result = import_bulk(self.db, submissions_path, facts_path,
                             as_of="2026-11-15", limit=1)
        self.assertEqual((result["candidates"], result["submissions_imported"],
                          result["facts_imported"], result["failures"]), (1, 1, 1, []))
        self.assertGreater(result["fact_rows"], 0)
        self.assertEqual(import_bulk(self.db, submissions_path, facts_path,
                                     as_of="2026-11-15", limit=1)["failures"], [])


if __name__ == "__main__":
    unittest.main()
