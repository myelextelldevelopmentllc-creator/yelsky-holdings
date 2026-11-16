import csv
import hashlib
import json
import contextlib
import io
import tempfile
import unittest
import sqlite3
from pathlib import Path

from research.cli import export_snapshot, main
from research.batch import ingest_batch, latest_candidates
from research.database import connect, import_companyfacts, import_submissions, import_tickers
from research.sec import SECClient, cik10
from research.listings import build_universe, classify, export_universe, read_directory


def meta(data, url="https://www.sec.gov/files/company_tickers.json"):
    return {"sha256": hashlib.sha256(json.dumps(data).encode()).hexdigest(), "url": url,
            "cache_path": "/tmp/fake-sec-response.json", "retrieved_at": "2026-11-15T00:00:00+00:00"}


TICKERS = {"0": {"cik_str": 320193, "ticker": "AAPL", "title": "Apple Inc."},
           "1": {"cik_str": 320193, "ticker": "AAPL.B", "title": "Apple Inc."},
           "2": {"cik_str": 789019, "ticker": "MSFT", "title": "Microsoft Corporation"}}
SUBMISSIONS = {"cik": "0000320193", "name": "Apple Inc.", "sic": "3571", "entityType": "operating",
               "tickers": ["AAPL"], "exchanges": ["Nasdaq"],
               "filings": {"recent": {"accessionNumber": ["0000320193-26-000001"],
                                      "form": ["10-K"], "filingDate": ["2026-11-01"],
                                      "reportDate": ["2026-09-30"],
                                      "acceptanceDateTime": ["2026-11-01T12:01:00.000Z"],
                                      "primaryDocument": ["report.htm"]},
                           "files": [{"name": "CIK0000320193-submissions-001.json"}]}}
FACTS = {"cik": 320193, "entityName": "Apple Inc.", "facts": {"us-gaap": {
    "Revenues": {"units": {"USD": [
        {"start": "2025-10-01", "end": "2026-09-30", "val": 100,
         "accn": "0000320193-26-000001", "fy": 2026, "fp": "FY", "form": "10-K", "filed": "2026-11-01"},
        {"start": "2025-10-01", "end": "2026-09-30", "val": 101,
         "accn": "0000320193-27-000001", "fy": 2027, "fp": "FY", "form": "10-K", "filed": "2027-11-01"}]}}}}}


def check_ingest_idempotence_and_point_in_time(tmp_path):
    with contextlib.closing(connect(tmp_path / "research.db")) as db, db:
        assert import_tickers(db, TICKERS, meta(TICKERS))["ticker_observations"] == 3
        for _ in range(2):
            assert import_submissions(db, SUBMISSIONS, meta(SUBMISSIONS))["older_files_remaining"] == 1
            assert import_companyfacts(db, FACTS, meta(FACTS))["facts_imported"] == 2
        assert db.execute("SELECT count(*) FROM issuers").fetchone()[0] == 2
        assert db.execute("SELECT count(*) FROM filings").fetchone()[0] == 1
        assert db.execute("SELECT count(*) FROM financial_facts").fetchone()[0] == 2
        initial = db.execute("SELECT value_json FROM financial_facts WHERE filed_date<=?",
                             ("2026-11-15",)).fetchall()
        assert [json.loads(row[0]) for row in initial] == [100]
        output = tmp_path / "export.csv"
        assert export_snapshot(db, output, meta(TICKERS)["sha256"])["rows"] == 3
        with output.open() as f:
            assert len(list(csv.DictReader(f))) == 3


def check_validation_rolls_back_bad_snapshot(tmp_path):
    with contextlib.closing(connect(tmp_path / "research.db")) as db, db:
        with unittest.TestCase().assertRaises(ValueError):
            import_tickers(db, {"0": TICKERS["0"], "1": {"ticker": "X"}}, meta(TICKERS))
        assert db.execute("SELECT count(*) FROM issuers").fetchone()[0] == 0
        bad = dict(SUBMISSIONS)
        bad["exchanges"] = []
        with unittest.TestCase().assertRaises(ValueError):
            import_submissions(db, bad, meta(bad))


def check_client_offline_cache_and_url_guard(tmp_path):
    client = SECClient("researcher@sample.org", tmp_path)
    url = "https://www.sec.gov/files/company_tickers.json"
    cache = client._cache_path(url)
    cache.write_text(json.dumps(TICKERS))
    data, metadata = client.get_json(url, offline=True)
    assert data == TICKERS and metadata["origin"] == "cache"
    with unittest.TestCase().assertRaises(ValueError):
        client.get_json("https://not-sec.gov/fake.json")
    with unittest.TestCase().assertRaises(FileNotFoundError):
        client.companyfacts(320193, offline=True)
    with unittest.TestCase().assertRaises(ValueError):
        cik10("123/45")


def check_cli_offline_integration(tmp_path):
    cache_dir = tmp_path / "raw"
    cache_dir.mkdir()
    client = SECClient("researcher@sample.org", cache_dir)
    sources = [("https://www.sec.gov/files/company_tickers.json", TICKERS),
               ("https://data.sec.gov/submissions/CIK0000320193.json", SUBMISSIONS),
               ("https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json", FACTS)]
    for url, data in sources:
        client._cache_path(url).write_text(json.dumps(data))
    flags = ["--db", str(tmp_path / "research.db"), "--cache", str(cache_dir),
             "--contact", "researcher@sample.org", "--offline"]
    output = io.StringIO()
    with contextlib.redirect_stdout(output):
        assert main(flags + ["sync-tickers"]) == 0
        assert main(flags + ["ingest", "320193"]) == 0
        assert main(flags + ["export", "--out", str(tmp_path / "out.csv")]) == 0
        assert main(flags + ["status"]) == 0
    with contextlib.closing(connect(tmp_path / "research.db")) as db, db:
        assert db.execute("SELECT count(*) FROM financial_facts").fetchone()[0] == 2


class PipelineTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.path = Path(self.temp_dir.name)

    def tearDown(self):
        self.temp_dir.cleanup()

    def test_ingest_idempotence_and_point_in_time(self):
        check_ingest_idempotence_and_point_in_time(self.path)

    def test_validation_rolls_back_bad_snapshot(self):
        check_validation_rolls_back_bad_snapshot(self.path)

    def test_client_offline_cache_and_url_guard(self):
        check_client_offline_cache_and_url_guard(self.path)

    def test_cli_offline_integration(self):
        check_cli_offline_integration(self.path)

    def test_batch_discovers_without_manual_ciks_and_filters_sic(self):
        class FixtureClient:
            def __init__(self):
                self.calls = []

            def submissions(self, cik, *, offline=False):
                self.calls.append(("submissions", cik))
                item = dict(SUBMISSIONS)
                item["cik"] = cik
                item["sic"] = "3571" if cik == "0000320193" else "6021"
                item["filings"] = {"recent": {}}
                return item, meta(item, f"https://data.sec.gov/submissions/CIK{cik}.json")

            def companyfacts(self, cik, *, offline=False):
                self.calls.append(("facts", cik))
                return FACTS, meta(FACTS)

        with contextlib.closing(connect(self.path / "batch.db")) as db, db:
            import_tickers(db, TICKERS, meta(TICKERS))
            self.assertEqual(latest_candidates(db, 1, 0), ["0000320193"])
            self.assertEqual(latest_candidates(db, 1, 1), ["0000789019"])
            self.assertEqual(latest_candidates(db, 1, 2), [])
            client = FixtureClient()
            result = ingest_batch(db, client, limit=2, sic_prefix="357", facts=True)
            self.assertEqual(result["candidates"], 2)
            self.assertEqual(result["submissions_imported"], 2)
            self.assertEqual(result["sic_matches"], 1)
            self.assertEqual(result["facts_imported"], 1)
            self.assertEqual(result["failures"], [])
            self.assertEqual(len(client.calls), 3)
            again = ingest_batch(db, client, limit=2, sic_prefix="357", facts=True, skip_existing=True)
            self.assertEqual(again["skipped_existing"], 0)  # empty filing fixtures are not proof of an import
            with self.assertRaises(ValueError):
                ingest_batch(db, client, limit=1001)
            with self.assertRaises(ValueError):
                ingest_batch(db, client, offset=-1)

    def test_exchange_classification_snapshot_and_sector_export(self):
        nasdaq = self.path / "nasdaqlisted.txt"
        other = self.path / "otherlisted.txt"
        nasdaq.write_text(
            "Symbol|Security Name|Market Category|Test Issue|Financial Status|Round Lot Size|ETF|NextShares\n"
            "AAPL|Apple Inc. Common Stock|Q|N|N|100|N|N\n"
            "AAAU|Physical Gold ETF|G|N|N|100|Y|N\n"
            "AAC-UN|Acquisition Units|G|N|N|100|N|N\n"
            "TEST|Test Corp Common Stock|G|Y|N|100|N|N\n"
            "File Creation Time: 1115202612:00|||||||\n")
        other.write_text(
            "ACT Symbol|Security Name|Exchange|CQS Symbol|ETF|Round Lot Size|Test Issue|NASDAQ Symbol\n"
            "MSFT|Microsoft Corporation Common Stock|N|MSFT|N|100|N|MSFT\n"
            "UNK|Unknown Holdings|N|UNK|N|100|N|UNK\n"
            "PREF|Preferred Shares of Example|N|PREF|N|100|N|PREF\n"
            "File Creation Time: 1115202612:00|||||||\n")
        with contextlib.closing(connect(self.path / "universe.db")) as db, db:
            import_tickers(db, TICKERS, meta(TICKERS))
            import_submissions(db, SUBMISSIONS, meta(SUBMISSIONS))
            report = build_universe(db, nasdaq, other, self.path / "full.csv")
            self.assertEqual(report["listings"], 7)
            self.assertTrue(report["nasdaq_file_time"].startswith("2026-11-15"))
            self.assertEqual((report["candidate_common"], report["excluded"], report["review"]), (2, 4, 1))
            rerun = build_universe(db, nasdaq, other, self.path / "again.csv")
            self.assertEqual(rerun["snapshot_id"], report["snapshot_id"])
            self.assertEqual(db.execute("SELECT count(*) FROM listing_observations").fetchone()[0], 7)
            with (self.path / "full.csv").open() as f:
                rows = {row["ticker"]: row for row in csv.DictReader(f)}
            self.assertEqual(sum(row["classification"] == "candidate_common" for row in rows.values()),
                             report["candidate_common"])
            self.assertEqual(rows["AAPL"]["classification"], "candidate_common")
            self.assertEqual(rows["AAAU"]["reason"], "etf_flag")
            self.assertEqual(rows["AAC-UN"]["classification"], "excluded")
            self.assertEqual(rows["UNK"]["classification"], "review")
            self.assertEqual(export_universe(db, report["snapshot_id"], self.path / "sector.csv", "357"), 1)
            self.assertEqual(export_universe(db, report["snapshot_id"], self.path / "candidates.csv",
                                             classification="candidate_common"), 2)
            self.assertEqual(classify({"name": "Acme Acquisition Corp Class A Ordinary Shares",
                                       "etf": "N", "test": "N"}),
                             ("review", "acquisition_company_requires_separate_model"))

    def test_listing_validation_prevents_partial_import(self):
        path = self.path / "bad.txt"
        path.write_text("Symbol|Security Name|Test Issue|ETF\nA|A Common Stock|N|Q\n")
        with self.assertRaises(ValueError):
            read_directory(path, "nasdaq")

    def test_existing_listing_snapshot_schema_migrates(self):
        database = self.path / "old.db"
        with contextlib.closing(sqlite3.connect(database)) as db, db:
            db.execute("CREATE TABLE listing_snapshots(snapshot_id TEXT PRIMARY KEY, created_at TEXT, "
                       "nasdaq_sha256 TEXT, other_sha256 TEXT, sec_snapshot_id TEXT)")
        with contextlib.closing(connect(database)) as db, db:
            columns = {row[1] for row in db.execute("PRAGMA table_info(listing_snapshots)")}
            self.assertIn("nasdaq_file_time", columns)
            self.assertIn("other_file_time", columns)
