import csv
import json
import tempfile
import unittest
from pathlib import Path

from research.batch import ingest_candidates, universe_candidates
from research.cli import main
from research.database import connect, import_companyfacts, import_submissions, import_tickers
from research.listings import build_universe
from research.metrics import annual_metrics, trailing_metrics
from research.report import build_report
from research.screening import run_screens
from research.strategies import evaluate

from test_pipeline import TICKERS, SUBMISSIONS, meta


def fixture_facts():
    tags = {}
    for tag, a, b in [
        ("Revenues", 100, 120), ("OperatingIncomeLoss", 12, 20),
        ("NetIncomeLoss", 10, 16),
        ("NetCashProvidedByUsedInOperatingActivities", 15, 22),
        ("PaymentsToAcquirePropertyPlantAndEquipment", 5, 6),
        ("DepreciationDepletionAndAmortization", 2, 3),
    ]:
        points = []
        for year, value in [(2025, a), (2026, b)]:
            points.append({"start": f"{year-1}-10-01", "end": f"{year}-09-30", "val": value,
                           "accn": f"accession-{year}", "form": "10-K", "filed": f"{year}-11-01"})
        tags[tag] = {"units": {"USD": points}}
    for tag, value in [("Assets", 100), ("Liabilities", 30)]:
        tags[tag] = {"units": {"USD": [{"end": "2026-09-30", "val": value,
                                         "accn": "accession-2026", "form": "10-K", "filed": "2026-11-01"}]}}
    tags["Revenues"]["units"]["USD"].extend([
        {"start": "2025-10-01", "end": "2026-09-30", "val": 999,
         "accn": "future-amendment", "form": "10-K/A", "filed": "2026-12-01"},
        {"start": "2026-07-01", "end": "2026-09-30", "val": 400,
         "accn": "quarterly", "form": "10-Q", "filed": "2026-10-15"},
    ])
    return {"cik": 320193, "entityName": "Apple Inc.", "facts": {"us-gaap": tags}}


class ResearchTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.path = Path(self.tmp.name)
        self.db = connect(self.path / "research.db")
        import_tickers(self.db, TICKERS, meta(TICKERS))
        import_submissions(self.db, SUBMISSIONS, meta(SUBMISSIONS))
        self.facts = fixture_facts()
        import_companyfacts(self.db, self.facts, meta(self.facts))
        nasdaq = self.path / "nasdaq.txt"
        other = self.path / "other.txt"
        nasdaq.write_text("Symbol|Security Name|Test Issue|ETF\nAAPL|Apple Inc. Common Stock|N|N\n"
                          "File Creation Time: 1115202612:00|||\n")
        other.write_text("ACT Symbol|Security Name|Exchange|ETF|Test Issue\n"
                         "MSFT|Microsoft Common Stock|N|N|N\n"
                         "File Creation Time: 1115202612:00||||\n")
        build_universe(self.db, nasdaq, other, self.path / "universe.csv")

    def tearDown(self):
        self.db.close()
        self.tmp.cleanup()

    def test_annual_period_and_filing_cutoff(self):
        before = annual_metrics(self.db, "0000320193", "2026-11-01")
        self.assertEqual(before["period_end"], "2025-09-30")
        current = annual_metrics(self.db, "0000320193", "2026-11-15")
        self.assertEqual(current["values"]["revenue"], 120)
        self.assertEqual(current["prior"]["revenue"], 100)
        self.assertEqual(current["values"]["free_cash_flow"], 16)
        self.assertEqual(current["values"]["depreciation_amortization"], 3)
        self.assertEqual(current["evidence"]["revenue"]["filed"], "2026-11-01")
        self.assertEqual(annual_metrics(self.db, "0000320193", "2026-12-03")["values"]["revenue"], 999)

    def test_trailing_cash_flow_requires_matching_interims_and_filing_cutoff(self):
        extra = {"cik": 320193, "facts": {"us-gaap": {}}}
        for tag, prior, current in [
            ("NetCashProvidedByUsedInOperatingActivities", 12, 3),
            ("PaymentsToAcquirePropertyPlantAndEquipment", 4, 5),
        ]:
            extra["facts"]["us-gaap"][tag] = {"units": {"USD": [
                {"start": "2024-10-01", "end": "2025-06-30", "val": prior,
                 "accn": "prior-q", "form": "10-Q", "filed": "2025-08-01"},
                {"start": "2025-10-01", "end": "2026-06-30", "val": current,
                 "accn": "current-q", "form": "10-Q", "filed": "2026-08-01"},
            ]}}
        import_companyfacts(self.db, extra, meta(extra))
        before = trailing_metrics(self.db, "0000320193", "2026-08-01")
        self.assertEqual(before["status"], "unavailable")
        result = trailing_metrics(self.db, "0000320193", "2026-10-31")
        self.assertEqual(result["free_cash_flow"], 10 + (3 - 5) - (12 - 4))
        self.assertEqual(result["period_end"], "2026-06-30")

    def test_candidate_ingestion_resume_and_full_report(self):
        snap, ciks = universe_candidates(self.db, 25)
        self.assertEqual(len(ciks), 2)
        self.assertEqual(universe_candidates(self.db, 25, sic_prefix="357")[1], ["0000320193"])
        class Client:
            def submissions(self, cik, *, offline=False):
                record = dict(SUBMISSIONS, cik=cik, name="Microsoft", sic="7372")
                return record, meta(record)

            def companyfacts(self, cik, *, offline=False):
                record = dict(fixture_facts(), cik=int(cik))
                return record, meta(record)
        result = ingest_candidates(self.db, Client(), limit=2)
        self.assertEqual(result["facts_imported"], 1)
        self.assertEqual(result["failures"], [])
        self.assertEqual(ingest_candidates(self.db, Client(), limit=2)["skipped_existing"], 2)
        self.assertEqual(universe_candidates(self.db, 1, offset=1)[1], ["0000789019"])
        prices = self.path / "prices.csv"
        prices.write_text("ticker,as_of,market_cap_usd\nAAPL,2026-11-14,200\nMSFT,2026-10-01,300\n")
        out = self.path / "dashboard.html"
        summary = build_report(self.db, out, "2026-11-15", prices)
        self.assertEqual((summary["candidates"], summary["quality_screened"],
                          summary["growth_screened"], summary["value_screened"]), (2, 2, 2, 1))
        html = out.read_text()
        self.assertIn('"snapshot_id":"' + snap, html)
        self.assertIn("Find the signal", html)
        self.assertIn("YELSKY HOLDINGS", html)
        self.assertIn("Download CSV", html)
        self.assertIn('id="next"', html)
        with out.with_suffix(".csv").open() as file:
            rows = {row["ticker"]: row for row in csv.DictReader(file)}
        self.assertEqual(rows["MSFT"]["value_reason"], "stale_market_cap")
        self.assertEqual(rows["AAPL"]["value_reason"], "screened")
        self.assertEqual(rows["AAPL"]["quality_reason"], "screened")
        self.assertGreater(float(rows["AAPL"]["growth_score"]), 50)
        self.assertIsNone(evaluate(annual_metrics(self.db, "0000320193", "2026-11-15"),
                                   sic="6021")["quality"]["score"])

    def test_browser_model_payload_and_embedded_controls(self):
        from datetime import date
        out = self.path / "interactive.html"
        build_report(self.db, out, "2026-11-15")
        html = out.read_text()
        payload = json.loads(html.split("const report=", 1)[1].split(";\nconst $", 1)[0])
        apple = next(row for row in payload["rows"] if row["ticker"] == "AAPL")
        self.assertEqual(apple["category"], "operating")
        self.assertEqual(apple["model"]["model_type"], "operating_dcf")
        self.assertIn("defaults", apple["model"])
        self.assertEqual(apple["model"]["defaults"]["shares"], 0)
        self.assertIn("Download model CSV", html)
        self.assertIn("Apply custom weights", html)
        self.assertNotIn("/*WORKBENCH_CODE*/", html)
        build_report(self.db, out, "2029-01-01")
        payload = json.loads(out.read_text().split("const report=", 1)[1].split(";\nconst $", 1)[0])
        self.assertTrue(all("defaults" not in row["model"] for row in payload["rows"]))

    def test_event_factor_uses_filing_date(self):
        submissions = dict(SUBMISSIONS)
        submissions.update({
            "cik": 320193, "name": "Apple Inc.", "sic": "3571",
            "tickers": ["AAPL"], "exchanges": ["NASDAQ"],
            "filings": {"recent": {
                "accessionNumber": ["event-accession"],
                "form": ["8-K"], "filingDate": ["2026-11-10"],
                "reportDate": [""], "acceptanceDateTime": [""],
                "primaryDocument": ["event.htm"],
            }},
        })
        import_submissions(self.db, submissions, meta(submissions))
        config = Path(__file__).parent.parent / "config" / "screens.json"
        run_screens(self.db, config, "2026-11-15", self.path / "events.csv",
                    strategy="event_driven")
        factor = self.db.execute(
            "SELECT f.period_end FROM factor_values f JOIN securities s USING(security_id) "
            "WHERE f.factor='event_recency' AND s.ticker='AAPL'"
        ).fetchone()
        self.assertEqual(factor["period_end"], "2026-11-10")

    def test_statement_history_is_exported_separately_with_provenance(self):
        extra = {"cik": 320193, "facts": {"us-gaap": {
            "ResearchAndDevelopmentExpense": {"units": {"USD": [{
                "start": "2025-10-01", "end": "2026-09-30", "val": 9,
                "form": "10-K", "filed": "2026-11-01", "accn": "annual-rd"}]}},
            "AssetsCurrent": {"units": {"USD": [{
                "end": "2026-09-30", "val": 70, "form": "10-K",
                "filed": "2026-11-01", "accn": "annual-assets"}]}}
        }}}
        import_companyfacts(self.db, extra, meta(extra))
        out = self.path / "statements.html"
        build_report(self.db, out, "2026-11-15")
        payload = json.loads(out.read_text().split("const report=", 1)[1].split(";\nconst $", 1)[0])
        apple = next(row for row in payload["rows"] if row["ticker"] == "AAPL")
        self.assertNotIn("history", apple)
        history = json.loads((out.parent / apple["history_path"]).read_text())
        self.assertEqual(history["as_of"], "2026-11-15")
        self.assertEqual(history["cik"], apple["cik"])
        self.assertEqual(payload["financial_history_root"], "statements-financials")
        self.assertEqual(apple["history_path"], f"{payload['financial_history_root']}/{history['cik']}.json")
        self.assertEqual(history["history"][0]["values"]["research_development"], 9)
        self.assertEqual(history["history"][0]["values"]["current_assets"], 70)
        self.assertEqual(history["history"][0]["evidence"]["research_development"]["accession"], "annual-rd")
        self.assertIn("Financial models", out.read_text())
        self.assertNotIn("/*VALUATION_CODE*/", out.read_text())

    def test_end_of_day_price_is_dated_and_not_a_market_cap(self):
        from research.massive import import_eod
        quote = {"close": 123.45, "as_of": "2026-11-13", "source": "Massive grouped daily bars", "currency": "USD", "adjustment_policy": "unadjusted"}
        snapshot = {"mode": "end_of_day", "as_of": "2026-11-13", "retrieved_at_utc": "2026-11-15T12:00:00+00:00", "prices": {"AAPL": quote}}
        cache = self.path / "raw" / "market" / "massive-eod.json"
        cache.parent.mkdir(parents=True)
        cache.write_text(json.dumps(snapshot))
        summary = import_eod(self.db, snapshot)
        self.assertEqual(summary["rows"], 1)
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM prices").fetchone()[0], 1)
        out = self.path / "exports" / "report.html"
        build_report(self.db, out, "2026-11-15")
        payload = json.loads(out.read_text().split("const report=", 1)[1].split(";\nconst $", 1)[0])
        apple = next(row for row in payload["rows"] if row["ticker"] == "AAPL")
        self.assertEqual(apple["market_price"]["close"], 123.45)
        self.assertIsNone(apple["market_cap_usd"])
        self.assertIn("Previous daily close", out.read_text())

    def test_cli_report_and_bad_prices(self):
        out = self.path / "cli.html"
        self.assertEqual(main(["--db", str(self.path / "research.db"), "research-report",
                               "--as-of", "2026-11-15", "--out", str(out)]), 0)
        self.assertTrue(out.exists())
        self.assertEqual(build_report(self.db, out, "2026-11-15")["value_screened"], 0)
        prices = self.path / "bad.csv"
        prices.write_text("ticker,as_of,market_cap_usd\nAAPL,2026-11-14,nan\n")
        with self.assertRaises(ValueError):
            build_report(self.db, out, "2026-11-15", prices)


if __name__ == "__main__":
    unittest.main()
