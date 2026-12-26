"""The SEC report download must apply the same annual outlay guard as Graphite."""
from copy import deepcopy
import csv
import json
import unittest
from unittest.mock import patch

from research.database import import_companyfacts, import_submissions
from research.metrics import annual_metrics, trailing_metrics
from research.report import build_report
from research.screening import run_screens
from test_pipeline import meta


class SignedOutlayExport(unittest.TestCase):
    def setUp(self):
        from test_workbench import WorkbenchTests

        case = WorkbenchTests()
        case.setUp()
        self.addCleanup(case.tearDown)
        self.db, self.root = case.db, case.root
        # SAH FY2025 amounts and accession from the Dec 19 SEC archive.
        # The other cases are synthetic controls in the same download.
        for ticker, cik, cash, outlay in [
            ("SAH", "0001043509", 567_400_000, -149_900_000),
            ("GAIN", "0000000101", 20, 8),
            ("LOSS", "0000000102", 3, 8),
            ("BURN", "0000000103", -3, 8),
            ("ZERO", "0000000104", 8, 8),
            ("NONE", "0000000105", 8, 0),
            ("GAP", "0000000106", 8, None),
            ("NOCFO", "0000000107", None, 8),
        ]:
            sah = ticker == "SAH"
            issuer = {"cik": cik, "name": "SONIC AUTOMOTIVE INC" if sah else "Test " + ticker, "sic": "5500"}
            import_submissions(self.db, issuer, meta(issuer))
            self.db.execute("INSERT INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)",
                            (case.snapshot, ticker, "N", issuer["name"], "N", "N",
                             "candidate_common", "fixture", cik, "fixture"))
            amounts = {"NetCashProvidedByUsedInOperatingActivities": cash,
                       "PaymentsToAcquirePropertyPlantAndEquipment": outlay,
                       "OperatingIncomeLoss": 367_500_000 if sah else 10,
                       "RevenueFromContractWithCustomerExcludingAssessedTax": 15_153_600_000 if sah else 100}
            period = dict(start="2025-01-01", end="2025-12-31", filed="2026-02-23", form="10-K",
                          accn="0001628280-26-010570" if sah else cik + "-26-000001")
            tags = {tag: {"units": {"USD": [dict(period, val=value)]}}
                    for tag, value in amounts.items() if value is not None}
            if ticker == "GAIN":
                for tag, value in amounts.items():
                    prior = -8 if tag == "PaymentsToAcquirePropertyPlantAndEquipment" else value
                    tags[tag]["units"]["USD"].append(dict(period, start="2024-01-01", end="2024-12-31", val=prior))
            facts = {"cik": cik, "facts": {"us-gaap": tags}}
            import_companyfacts(self.db, facts, meta(facts))

    def export(self):
        result = build_report(self.db, self.root / "index.html", "2026-12-19", external_data=True)
        with open(result["csv"], newline="", encoding="utf-8") as file:
            return {row["ticker"]: row for row in csv.DictReader(file)}

    def test_issuer_download_withholds_only_unsupported_cash_flow(self):
        # Record the legacy run before moving this fixture to the issuer report.
        # Its historical score survives even though reweighting must omit FCF.
        config = self.root / "screens.json"
        config.write_text(json.dumps({"min_peers": 5, "strategies": {
            "quality": {"min_weight_coverage": 1, "weights": {"operating_margin": .5, "fcf_margin": .5}}}}))
        run = run_screens(self.db, config, "2026-12-19", self.root / "screens.csv")["runs"][0]
        rank, score, components = self.db.execute(
            "SELECT rank, score, components_json FROM screen_results JOIN securities USING(security_id) "
            "WHERE run_id=? AND ticker='SAH'", (run["run_id"],)).fetchone()
        self.assertIsNotNone(rank)
        self.assertIn("fcf_margin", json.loads(components))
        self.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        rows = self.export()
        for ticker, expected in {"SAH": None, "GAIN": 12, "LOSS": -5, "BURN": -11,
                                 "ZERO": 0, "NONE": 8, "GAP": None, "NOCFO": None}.items():
            with self.subTest(ticker=ticker):
                value = rows[ticker]["free_cash_flow_usd"]
                if expected is None:
                    self.assertEqual(value, "")
                else:
                    self.assertEqual(float(value), expected)
        self.assertEqual(float(rows["SAH"]["revenue_usd"]), 15_153_600_000)
        self.assertEqual(float(rows["SAH"]["quality_score"]), score)
        chunk = json.loads((self.root / "index-data/chunk-0000.json").read_text())
        sah = next(row for row in chunk["rows"] if row["ticker"] == "SAH")
        self.assertIsNone(sah["metrics"]["free_cash_flow"])
        self.assertIsNone(sah["selection"]["values"]["fcf"])
        self.assertIsNone(sah["screens"]["quality"]["signals"]["free_cash_flow"])
        self.assertNotIn("fcf_margin", sah["screens"]["quality"]["components"])
        self.assertIn("operating_margin", sah["screens"]["quality"]["components"])
        self.assertNotIn("defaults", sah["model"])
        self.assertEqual(sah["screens"]["quality"]["rank"], rank)
        self.assertEqual(sah["screens"]["quality"]["run_id"], run["run_id"])
        history = json.loads((self.root / sah["history_path"]).read_text())["history"][0]
        self.assertIsNone(history["values"]["free_cash_flow"])
        self.assertEqual(history["values"]["operating_cash"], 567_400_000)
        self.assertEqual(history["values"]["capex"], -149_900_000)
        self.assertEqual(history["evidence"]["capex"], {
            "accession": "0001628280-26-010570", "filed": "2026-02-23",
            "tag": "PaymentsToAcquirePropertyPlantAndEquipment", "value": -149_900_000,
            "cik": "0001043509", "taxonomy": "us-gaap", "unit": "USD", "currency": "USD",
            "form": "10-K", "start": "2025-01-01", "end": "2025-12-31"})

        fresh = run_screens(self.db, config, "2026-12-19", self.root / "fresh.csv")["runs"][0]
        with open(fresh["output"], newline="", encoding="utf-8") as file:
            ranked = {r["ticker"]: r for r in csv.DictReader(file)}
        self.assertEqual(ranked["SAH"]["reason"], "insufficient_factor_coverage")
        self.assertEqual((ranked["SAH"]["rank"], ranked["SAH"]["score"]), ("", ""))
        self.assertNotIn("fcf_margin", json.loads(ranked["SAH"]["components_json"]))
        self.assertEqual(json.loads(ranked["GAIN"]["components_json"])["fcf_margin"]["peers"], 5)
        self.assertFalse(self.db.execute(
            "SELECT 1 FROM factor_values JOIN securities USING(security_id) "
            "WHERE run_id=? AND ticker='SAH' AND factor='fcf_margin'", (fresh["run_id"],)).fetchone())
        saved = self.db.execute(
            "SELECT rank, score, components_json FROM screen_results JOIN securities USING(security_id) "
            "WHERE run_id=? AND ticker='SAH'", (run["run_id"],)).fetchone()
        self.assertEqual(tuple(saved), (rank, score, components))

    def test_embedded_report_protects_individual_years_without_mutating_source(self):
        self.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        raw = annual_metrics(self.db, "0001043509", "2026-12-19")
        before = deepcopy(raw)
        self.assertEqual(raw["values"]["free_cash_flow"], 717_300_000)

        def source(db, cik, as_of):
            return raw if cik == "0001043509" else annual_metrics(db, cik, as_of)

        out = self.root / "inline.html"
        with patch("research.report.annual_metrics", side_effect=source):
            build_report(self.db, out, "2026-12-19")
        self.assertEqual(raw, before)
        payload = json.loads(out.read_text().split("const report=", 1)[1].split(";\nconst $", 1)[0])
        rows = {row["ticker"]: row for row in payload["rows"]}
        self.assertIsNone(rows["SAH"]["metrics"]["free_cash_flow"])
        self.assertNotIn("717300000", json.dumps(rows["SAH"]))
        self.assertEqual(rows["GAIN"]["metrics"]["free_cash_flow"], 12)
        self.assertEqual(rows["BURN"]["metrics"]["free_cash_flow"], -11)
        current, prior = json.loads((self.root / rows["GAIN"]["history_path"]).read_text())["history"]
        self.assertEqual(current["values"]["free_cash_flow"], 12)
        self.assertEqual(prior["values"]["capex"], -8)
        self.assertIsNone(prior["values"]["free_cash_flow"])

    def test_positive_trailing_outlay_does_not_clear_negative_annual_base(self):
        # Synthetic interim amounts can offset the negative annual payment.
        # The resulting TTM FCF still depends on the unsupported annual sign.
        self.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        cik = "0000000103"
        self.db.execute("UPDATE financial_facts SET value_json='-1' WHERE cik=? "
                        "AND tag='PaymentsToAcquirePropertyPlantAndEquipment'", (cik,))
        facts = {"cik": cik, "facts": {"us-gaap": {}}}
        for tag, prior, current in [("NetCashProvidedByUsedInOperatingActivities", 10, 20),
                                    ("PaymentsToAcquirePropertyPlantAndEquipment", 2, 5)]:
            facts["facts"]["us-gaap"][tag] = {"units": {"USD": [
                dict(start="2025-01-01", end="2025-06-30", filed="2025-08-01", form="10-Q",
                     accn=cik + "-25-000001", val=prior),
                dict(start="2026-01-01", end="2026-06-30", filed="2026-08-01", form="10-Q",
                     accn=cik + "-26-000002", val=current)]}}
        import_companyfacts(self.db, facts, meta(facts))
        raw = trailing_metrics(self.db, cik, "2026-12-19")
        self.assertEqual(raw["free_cash_flow"], 5)
        self.export()
        chunk = json.loads((self.root / "index-data/chunk-0000.json").read_text())
        trailing = next(row["trailing"] for row in chunk["rows"] if row["cik"] == cik)
        self.assertEqual(trailing["status"], "unavailable")
        self.assertEqual(trailing["reason"], "negative_annual_payment")
        self.assertIsNone(trailing["free_cash_flow"])
        self.assertEqual(trailing["evidence"], raw["evidence"])
        self.assertEqual(trailing["current_ytd_fcf"], 15)

    def test_legacy_download_keeps_its_existing_convention(self):
        self.assertEqual(float(self.export()["SAH"]["free_cash_flow_usd"]), 717_300_000)
