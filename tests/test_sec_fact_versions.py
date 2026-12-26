"""Source replay and deliberately contradictory copies. No external requests."""
import hashlib
from itertools import permutations
import json
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
import unittest

from research.database import SCHEMA, connect, import_companyfacts
from research.metrics import annual_metrics
from research.report import _sec_annual_view
from research.sec_fact_versions import SCHEMA as VERSION_SCHEMA, disputed_inputs

CIK = "0000751365"
ACCESSION = "0001628280-26-024204"
CUTOFF = "2026-12-25"
# Virco Manufacturing FY2026 10-K, 2026-04-08, SEC tables R3, R5, R10
# (thousands) and R39 (millions). Amounts below are scaled to USD.
SOURCE = {
    "cash": ("CashAndCashEquivalentsAtCarryingValue", 14_400_000),
    "current_assets": ("AssetsCurrent", 98_729_000),
    "current_liabilities": ("LiabilitiesCurrent", 31_982_000),
    "debt_current": ("LongTermDebtCurrent", 269_000),
    "equity": ("StockholdersEquity", 105_931_000),
    "revenue": ("RevenueFromContractWithCustomerExcludingAssessedTax", 199_652_000),
    "operating_income": ("OperatingIncomeLoss", 3_659_000),
    "interest_expense": ("InterestExpense", 300_000),
    "net_income": ("NetIncomeLoss", 2_568_000),
    "operating_cash": ("NetCashProvidedByUsedInOperatingActivities", -841_000),
    "capex": ("PaymentsToAcquirePropertyPlantAndEquipment", 5_854_000),
}
FLOW = {"revenue", "operating_income", "interest_expense", "net_income", "operating_cash", "capex"}


def packet(field="capex", copies=({},)):
    facts = {}
    for key, (tag, amount) in SOURCE.items():
        point = dict(form="10-K", accn=ACCESSION, end="2026-01-31", filed="2026-04-08",
                     val=amount, fy=2026, fp="FY")
        if key in FLOW:
            point["start"] = "2025-02-01"
        facts[tag] = {"units": {"USD": [{**point, **extra} for extra in (copies if key == field else [{}])]}}
    return {"cik": CIK, "facts": {"us-gaap": facts}}


def load(db, *args, label=""):
    data = packet(*args)
    raw = (label + json.dumps(data, sort_keys=True)).encode()
    # This is a local re-expression, not the original SEC ZIP member.
    meta = dict(sha256=hashlib.sha256(raw).hexdigest(), url="local-issuer-qa",
                cache_path="private-sentinel", retrieved_at="2026-12-25T00:00:00+00:00")
    return import_companyfacts(db, data, meta)


def read(db, day=CUTOFF):
    metrics = annual_metrics(db, CIK, day)
    return _sec_annual_view(db, CIK, day, metrics, {})[0]


def versions(db, field="capex"):
    return [json.loads(r[0]) for r in db.execute(
        "SELECT receipt_json FROM sec_fact_versions WHERE cik=? AND tag=? ORDER BY receipt_json",
        (CIK, SOURCE[field][0]))]


class FactVersions(unittest.TestCase):
    def db(self):
        db = connect(":memory:")
        self.addCleanup(db.close)
        return db

    def test_published_amounts_and_single_source_fiscal_dates(self):
        db = self.db()
        self.assertEqual(load(db)["facts_imported"], 11)
        self.assertEqual(read(db)["values"], {**{k: v for k, (_, v) in SOURCE.items()},
                                             "free_cash_flow": -6_695_000})
        self.assertEqual(versions(db), [])
        self.assertNotIn("private-sentinel", json.dumps(read(db)))

    def test_amount_form_and_cutoff_collisions_are_order_independent(self):
        for field in ("cash", "operating_cash", "capex", "net_income"):
            amount = SOURCE[field][1]
            for changed, keep in (({}, True), ({"val": float(amount)}, True),
                                  ({"val": 111}, False), ({"form": "10-K/A"}, False),
                                  ({"form": "10-Q"}, False), ({"val": True}, False),
                                  ({"filed": CUTOFF, "val": 999}, True),
                                  ({"filed": "2026-04-09"}, False)):
                for order in permutations(({}, changed)):
                    with self.subTest(field=field, changed=changed, order=order):
                        db = self.db()
                        load(db, field, order)
                        visible = read(db)["values"]
                        if keep:
                            self.assertEqual(visible[field], amount)
                        else:
                            self.assertNotIn(field, visible)
                            if field in ("capex", "operating_cash"):
                                self.assertNotIn("free_cash_flow", visible)
                        self.assertEqual(visible["equity"], 105_931_000)
                        if "filed" in changed:
                            self.assertEqual(read(db, changed["filed"])["values"][field], amount)
                            self.assertNotIn(field, read(db, "2026-12-26")["values"])

    def test_repeated_imports_multiple_sources_no_synthetic_null_in_archive(self):
        for orders in permutations(({}, {"val": 111}, {"val": 222})):
            db = self.db()
            for change in orders * 2:
                load(db, "capex", [change])
            history = versions(db)
            self.assertEqual(len(history), 3)
            self.assertEqual({r[6] for r in history}, {"111", "222", "5854000"})
            self.assertEqual(len({r[13] for r in history}), 3)
            self.assertNotIn("capex", read(db)["values"])
            self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(), [])

    def test_new_accession_is_a_separate_vintage(self):
        db = self.db()
        amended = {"val": 100, "form": "10-K/A", "filed": "2026-05-05", "accn": "0001628280-26-099991"}
        load(db, "capex", [{}, amended])
        self.assertEqual(versions(db), [])
        self.assertEqual(read(db, "2026-05-05")["values"]["capex"], SOURCE["capex"][1])
        new = read(db, "2026-05-06")
        self.assertEqual(new["values"]["capex"], 100)
        self.assertIsNone(new["values"].get("free_cash_flow"))

    def test_additive_migration_and_reopen(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "test.db"
            old = sqlite3.connect(path)
            old.executescript(SCHEMA.removesuffix(VERSION_SCHEMA))
            old.execute("INSERT INTO issuers VALUES (?,?,?,?,?)", (CIK, "Virco", None, None, "2026"))
            old.execute("INSERT INTO sources VALUES ('first','local','private','2026')")
            old.execute("INSERT INTO financial_facts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (CIK, "us-gaap", SOURCE["capex"][0], "USD", "2025-02-01", "2026-01-31",
                         "5854000", ACCESSION, "10-K", "2026-04-08", 2026, "FY", "", "first"))
            old.commit()
            old.close()
            db = connect(path)
            load(db, "capex", [{"val": 111}])
            db.close()
            db = connect(path)
            try:
                self.assertEqual(len(versions(db)), 2)
                self.assertIn("first", {r[13] for r in versions(db)})
                self.assertTrue(disputed_inputs(db, CIK, CUTOFF))
                self.assertEqual(db.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            finally:
                db.close()

    def test_failed_storage_is_atomic(self):
        db = self.db()
        load(db)
        db.execute("CREATE TRIGGER reject_copy BEFORE INSERT ON sec_fact_versions "
                   "BEGIN SELECT RAISE(ABORT, 'simulated storage failure'); END")
        with self.assertRaises(sqlite3.IntegrityError):
            load(db, "cash", [{"val": 123}])
        self.assertEqual(read(db)["values"]["cash"], 14_400_000)
        self.assertEqual(db.execute("SELECT COUNT(*) FROM sources").fetchone()[0], 1)
        self.assertFalse(versions(db, "cash"))

    def test_quarter_conflicts_cannot_promote_an_alternate_start(self):
        from test_filing_view import FilingViewTests
        from research.filing_view import latest_quarterly_filing
        for prior in (True, False):
            case = FilingViewTests()
            case.setUp()
            self.addCleanup(case.tearDown)
            begin = "2025-01-01" if prior else "2026-01-01"
            end = "2025-09-30" if prior else "2026-09-30"
            case.add_comparison()
            case.add_comparison(start=begin, end=end, val=59)
            case.add_comparison(start=begin[:-1]+"2", end=end, val=42)
            result = latest_quarterly_filing(case.db, "0000320193", "2026-11-11")
            self.assertFalse(result["comparative_facts"])
            requested = [f for f in result["facts"] if f["key"] == "revenue"]
            self.assertEqual(len(requested), 2 if prior else 1)
            self.assertIn("three_months", {r["basis"] for r in requested})
            self.assertIn({"key": "revenue", "basis": "year_to_date",
                           "reason": "conflicting_prior_observations" if prior else "conflicting_observations"},
                          result["excluded_facts"])

    def test_future_version_does_not_erase_first_filed_quarter(self):
        from test_filing_view import FilingViewTests
        from research.filing_view import latest_quarterly_filing
        case = FilingViewTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        case.add_comparison(filed="2026-11-11", val=111)
        case.add_comparison()
        earlier = latest_quarterly_filing(case.db, "0000320193", "2026-11-11")
        self.assertEqual(earlier["comparative_facts"][0]["value"], 42)
        later = latest_quarterly_filing(case.db, "0000320193", "2026-11-12")
        self.assertEqual(later["comparative_facts"], [])
        self.assertEqual(earlier["facts"], later["facts"])

    def test_disputed_amendment_prevents_fallback_until_clean_restatement(self):
        for key in ("capex", "operating_cash", "net_income", "cash", "current_assets", "revenue", "equity"):
            db = self.db()
            new = dict(accn="0001628280-26-088999", form="10-K/A", filed="2026-08-28")
            load(db, key, [{}, dict(new, val=11), dict(new, val=22)])
            self.assertEqual(read(db, "2026-08-28")["values"][key], SOURCE[key][1])
            self.assertNotIn(key, read(db, "2026-08-29")["values"])
            load(db, key, [dict(new, accn="0001628280-26-099999", filed="2026-09-22", val=33)])
            self.assertEqual(read(db, "2026-09-23")["values"][key], 33)

    def test_cover_count_and_quarter_have_the_same_conflict_clock(self):
        from research.database import import_submissions
        from research.filing_view import latest_quarterly_filing
        from research.sec_market_caps import select_shares
        from test_pipeline import meta
        accession = "0001628280-26-060657"
        filing = {"cik": CIK, "name": "VIRCO MFG CORPORATION", "filings": {"recent": {
            "accessionNumber":[accession], "form":["10-Q"], "filingDate":["2026-09-04"],
            "reportDate":["2026-07-31"], "acceptanceDateTime":["2026-09-04T13:06:59"],
            "primaryDocument":["virc-20260731.htm"]}}}
        original = dict(val=15763815, end="2026-09-04", accn=accession, form="10-Q", filed="2026-09-04")
        for frame in ("", "CY2026Q3"):
            conflict = dict(original, frame=frame, val=111, filed="2026-09-05")
            for order in permutations((original, conflict)):
                for serial in (True, False):
                    db = self.db()
                    import_submissions(db, filing, meta(filing))
                    for block in ([[r] for r in order] if serial else [list(order)]):
                        packet = {"cik": CIK, "facts":{"dei":{"EntityCommonStockSharesOutstanding":{
                            "units":{"shares":block}}}}}
                        import_companyfacts(db, packet, meta(packet))
                    self.assertIsNone(select_shares(db,CIK,"2026-09-04")[0])
                    self.assertEqual(select_shares(db,CIK,"2026-09-05")[0]["shares"], 15763815)
                    self.assertEqual(latest_quarterly_filing(db,CIK,"2026-09-05")["facts"][0]["value"],15763815)
                    self.assertEqual(select_shares(db,CIK,"2026-09-06"), (None,"conflicting_share_values"))
                    self.assertFalse(latest_quarterly_filing(db,CIK,"2026-09-06")["facts"])
