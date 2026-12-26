"""Prevent conflicting source pairs in annual files and summary chunks."""
from copy import deepcopy
import csv
import json
from pathlib import Path
import tempfile
import unittest

from research.database import connect, import_companyfacts, import_submissions
from research.metrics import annual_metrics, trailing_metrics
from research.report import build_report, _sec_cash_view
from test_pipeline import meta


class CashPublication(unittest.TestCase):
    def setUp(self):
        self.db = connect(":memory:")
        self.addCleanup(self.db.close)
        self.db.execute("INSERT INTO listing_snapshots VALUES(?,?,?,?,?,?,?)",
                        ("tests", "2026-12-19", "report", "cash", "controls", "", ""))

    def issuer(self, symbol, cik, rows):
        issuer = {"cik": cik, "name": symbol}
        import_submissions(self.db, issuer, meta(issuer))
        self.db.execute("INSERT INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)",
                        ("tests", symbol, "N", symbol, "N", "N", "sec_issuer", "test", cik, "test"))
        tags = {}
        for year, end, filed, accession, cash, payment in rows:
            for key, value in (("NetCashProvidedByUsedInOperatingActivities", cash),
                               ("PaymentsToAcquirePropertyPlantAndEquipment", payment)):
                if value is None:
                    continue
                tags.setdefault(key, {"units": {"USD": []}})["units"]["USD"].append({
                    "start": f"{year}-01-01", "end": f"{year}-{end}", "filed": filed,
                    "accn": accession, "val": value, "form": "10-K" if end == "12-31" else "10-Q"})
        values = {"cik": cik, "facts": {"us-gaap": tags}}
        import_companyfacts(self.db, values, meta(values))

    def test_amended_comparative_column_does_not_mix_filings(self):
        cik = "0001559720"
        self.issuer("ABNB", cik, [
            (2022, "12-31", "2023-02-17", "0001559720-23-000003", 3430000000, 25000000),
            (2022, "12-31", "2025-02-13", "0001559720-25-000010", 3430000000, None),
            (2021, "12-31", "2023-02-17", "0001559720-23-000003", 2313000000, 25000000),
            (2021, "12-31", "2024-02-16", "0001559720-24-000006", 2313000000, None),
            (2020, "12-31", "2023-02-17", "0001559720-23-000003", -740000000, 37000000)])
        metrics = annual_metrics(self.db, cik, "2026-12-19")
        source = deepcopy(metrics)
        self.assertEqual(metrics["values"]["free_cash_flow"], 3405000000)
        view, _, omit = _sec_cash_view(metrics, {})
        self.assertIsNone(view["prior"]["free_cash_flow"])
        self.assertIn("fcf_growth_1y", omit)
        self.assertEqual(metrics, source)
        with tempfile.TemporaryDirectory() as root:
            result = build_report(self.db, Path(root)/"index.html", "2026-12-19", external_data=True)
            history = json.loads((Path(root)/"index-financials"/(cik+".json")).read_text())["history"]
            self.assertEqual([p["values"]["free_cash_flow"] for p in history], [None, None, -777000000])
            self.assertEqual(history[0]["values"]["capex"], 25000000)
            # The publisher binds the source CIK, period and actual amount
            # to each raw filing receipt, even when the pair cannot yield FCF.
            identity = {"cik": cik, "start": "2022-01-01", "end": "2022-12-31",
                        "form": "10-K", "unit": "USD", "currency": "USD", "taxonomy": "us-gaap"}
            self.assertEqual(set(metrics["evidence"]), {"operating_cash", "capex"})
            self.assertEqual(history[0]["evidence"], {
                "operating_cash": {**metrics["evidence"]["operating_cash"], **identity, "value": 3430000000},
                "capex": {**metrics["evidence"]["capex"], **identity, "value": 25000000},
            })
            self.assertEqual(history[0]["evidence"]["operating_cash"]["accession"], "0001559720-25-000010")
            self.assertEqual(history[0]["evidence"]["capex"]["accession"], "0001559720-23-000003")
            with open(result["csv"], newline="", encoding="utf-8-sig") as f:
                self.assertEqual(next(csv.DictReader(f))["free_cash_flow_usd"], "")
        before = annual_metrics(self.db, cik, "2023-02-18")
        self.assertEqual(_sec_cash_view(before, {})[0]["values"]["free_cash_flow"], 3405000000)

    def test_mixed_comparative_outlay_only_invalidates_dependent_totals(self):
        # Controlled amounts reproduce a filing classification change.
        cik = "0001901203"
        self.issuer("UCFI", cik, [
            (2025, "12-31", "2026-10-26", "0001213900-26-112531", -9255135, 500000),
            (2026, "09-30", "2026-11-05", "0001213900-26-116411", -12554776, 212213),
            (2025, "09-30", "2026-11-05", "0001213900-26-116411", -5707674, None),
            (2025, "09-30", "2025-11-19", "0001213900-25-112657", None, 444499)])
        raw = trailing_metrics(self.db, cik, "2026-12-19")
        self.assertEqual(raw["free_cash_flow"], -16369951)
        with tempfile.TemporaryDirectory() as root:
            build_report(self.db, Path(root)/"index.html", "2026-12-19", external_data=True)
            row = json.loads((Path(root)/"index-data/chunk-0000.json").read_text())["rows"][0]
            self.assertEqual(row["metrics"]["free_cash_flow"], -9755135)
            self.assertEqual(row["period_starts"]["operating_cash"], "2025-01-01")
            self.assertEqual(row["trailing"]["status"], "unavailable")
            self.assertEqual(row["trailing"]["evidence"], raw["evidence"])
            self.assertEqual(row["trailing"]["current_ytd_fcf"], raw["current_ytd_fcf"])
            for key in ("prior_ytd_fcf", "free_cash_flow"):
                self.assertIsNone(row["trailing"][key])

    def test_growth_and_margins_with_conflicting_scope(self):
        from research.report import _sec_comparison_omissions
        # Two periods with a tag transition and mismatched prior income source.
        # Keep all inputs visible and require evidence before deriving a change.
        revenue = "RevenueFromContractWithCustomerExcludingAssessedTax"

        def period(year, tag, accession):
            common = {"filed": str(year+1)+"-02-28", "accession": accession}
            return {"period_end": str(year)+"-12-31", "values": {"capex": 10},
                    "evidence": {"revenue": dict(common, tag=tag),
                                 "operating_income": dict(common, tag="OperatingIncomeLoss"),
                                 "capex": dict(common, tag="PaymentsToAcquirePropertyPlantAndEquipment")}}

        current = period(2025, "Revenues", "0001562762-26-000020")
        prior = period(2024, revenue, "0001562762-25-000038")
        prior["evidence"]["operating_income"] = current["evidence"]["operating_income"]
        data = {"history": [current, prior]}
        original = deepcopy(data)
        omit = _sec_comparison_omissions(data)
        self.assertTrue({"operating_margin_change", "operating_margin_stability",
                         "revenue_growth", "revenue_growth_consistency"} <= omit)
        self.assertNotIn("operating_margin", omit)
        self.assertNotIn("capex_intensity", omit)
        self.assertEqual(original, data)
        prior["evidence"]["revenue"] = current["evidence"]["revenue"]
        self.assertNotIn("revenue_growth", _sec_comparison_omissions(data))
        self.assertNotIn("operating_margin_change", _sec_comparison_omissions(data))
        current["period_starts"] = {"revenue": "2025-01-04"}
        self.assertIn("revenue_growth", _sec_comparison_omissions(data))
        current["values"]["capex"] = -1
        self.assertIn("capex_intensity", _sec_comparison_omissions(data))

    def test_cash_flow_requires_matching_retained_fiscal_dates(self):
        cik = "0000789019"
        # Microsoft FY26 face amounts. Other starts below are adverse controls.
        self.issuer("MSFT", cik, [
            (2026, "06-30", "2026-07-29", "0001193125-26-323660", 182935000000, 115948000000)])
        for cash, payment, expected in [
                ("2025-07-01", "2025-07-01", 66987000000),
                ("2025-07-01", "2025-07-03", None),
                ("2025-07-01", "2025-08-01", None),
                ("2025-08-01", "2025-08-01", None)]:
            with self.subTest(cash=cash, payment=payment), tempfile.TemporaryDirectory() as root:
                self.db.execute("UPDATE financial_facts SET form='10-K', start_date=CASE WHEN tag=? THEN ? ELSE ? END",
                                ("NetCashProvidedByUsedInOperatingActivities", cash, payment))
                result = build_report(self.db, Path(root)/"index.html", "2026-10-29", external_data=True)
                row = json.loads((Path(root)/"index-data/chunk-0000.json").read_text())["rows"][0]
                period = json.loads((Path(root)/row["history_path"]).read_text())["history"][0]
                self.assertEqual(period["period_starts"], {"operating_cash": cash, "capex": payment})
                self.assertEqual(period["values"]["capex"], 115948000000)
                self.assertEqual(period["values"]["free_cash_flow"], expected)
                self.assertEqual(row["metrics"]["free_cash_flow"], expected)
                self.assertEqual(row["selection"]["values"]["fcf"], expected)
                with open(result["csv"], newline="", encoding="utf-8-sig") as f:
                    value = next(csv.DictReader(f))["free_cash_flow_usd"]
                self.assertEqual(float(value) if value else None, expected)
