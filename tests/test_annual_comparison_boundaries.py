"""Exercise annual filing eligibility through the SEC report and percentile screens."""
from copy import deepcopy
import csv
from datetime import date, timedelta
import json
from pathlib import Path
import tempfile
import unittest

from research.database import connect, import_companyfacts, import_submissions
from research.filing_notes import with_period_starts
from research.metrics import annual_metrics
from research.report import _sec_cash_view, _sec_comparison_omissions, build_report
from research.screening import run_screens
from test_pipeline import meta


AS_OF = "2026-03-01"
CIK = "0000002000"
SALES = "Revenues"
CASH = "NetCashProvidedByUsedInOperatingActivities"
PAYMENT = "PaymentsToAcquirePropertyPlantAndEquipment"
INCOME = "OperatingIncomeLoss"
NET = "NetIncomeLoss"
DA = "DepreciationDepletionAndAmortization"


class AnnualComparisons(unittest.TestCase):
    def setUp(self):
        self.db = connect(":memory:")
        self.addCleanup(self.db.close)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.db.execute("INSERT INTO listing_snapshots VALUES(?,?,?,?,?,?,?)",
                        ("annual", AS_OF, "report", "periods", "controls", "", ""))
        self.caps = self.root / "caps.csv"
        self.caps.write_text("ticker,as_of,market_cap_usd\n")
        self.issuer("TEST", 0)

    def issuer(self, ticker, number, scale=1):
        cik = f"{2000 + number:010d}"
        issuer = {"cik": cik, "name": ticker, "sic": "3571"}
        import_submissions(self.db, issuer, meta(issuer))
        self.db.execute("INSERT INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)",
                        ("annual", ticker, "N", ticker, "N", "N", "sec_issuer", "test", cik, "test"))
        with self.caps.open("a") as f:
            f.write(f"{ticker},{AS_OF},{300 * scale}\n")
        tags = {}
        for year in range(2025, 2019, -1):
            amounts = {SALES: 120 if year == 2025 else 100, INCOME: 72, NET: 40, DA: 18,
                       CASH: 60 if year == 2025 else 50, PAYMENT: 10}
            balances = {"LongTermDebtCurrent": 12, "LongTermDebtNoncurrent": 60,
                        "CashAndCashEquivalentsAtCarryingValue": 12}
            for tag, value in {**amounts, **balances}.items():
                fact = dict(end=f"{year}-12-31", filed=f"{year+1}-02-10",
                            accn=f"{cik}-{year-1999:02d}-000001", form="10-K", val=value * scale)
                if tag in amounts:
                    fact["start"] = f"{year}-01-01"
                tags.setdefault(tag, {"units": {"USD": []}})["units"]["USD"].append(fact)
        facts = {"cik": cik, "facts": {"us-gaap": tags}}
        import_companyfacts(self.db, facts, meta(facts))

    def change(self, tag, year, start, amount):
        self.db.execute("UPDATE financial_facts SET start_date=?,value_json=? "
                        "WHERE cik=? AND tag=? AND end_date=?",
                        (start, str(amount), CIK, tag, f"{year}-12-31"))

    def publish(self, as_of=AS_OF):
        result = build_report(self.db, self.root / "index.html", as_of, self.caps, external_data=True)
        rows = json.loads((self.root / "index-data/chunk-0000.json").read_text())["rows"]
        row = next(item for item in rows if item["ticker"] == "TEST")
        history = json.loads((self.root / row["history_path"]).read_text())["history"]
        with open(result["csv"], newline="", encoding="utf-8") as file:
            export = next(r for r in csv.DictReader(file) if r["ticker"] == "TEST")
        return row, history, export

    def test_each_year_needs_its_own_duration_and_eligible_receipt(self):
        raw = annual_metrics(self.db, CIK, AS_OF)
        self.assertTrue({"revenue_growth", "operating_cash_growth", "operating_income_growth",
                         "ev_ebitda", "debt_ebitda"} <= _sec_comparison_omissions(raw))
        years = with_period_starts(self.db, CIK, raw["history"], AS_OF)
        for days in (92, 349, 350, 366, 371, 380, 381):
            with self.subTest(prior_days=days):
                prior = deepcopy(years[1])
                prior["period_starts"]["revenue"] = (date(2024, 12, 31) - timedelta(days=days-1)).isoformat()
                prior["values"]["revenue"] = 30
                inputs = {"history": [years[0], prior]}
                before = deepcopy(inputs)
                omit = _sec_comparison_omissions(inputs, AS_OF)
                self.assertEqual("revenue_growth" in omit, not 350 <= days <= 380)
                self.assertEqual("revenue_growth_1y" in omit, not 350 <= days <= 380)
                self.assertEqual(inputs, before)
        for i in (0, 1):
            for bad in ({"start": "2024-10-01"}, {"filed": AS_OF}, {"filed": "2022-01-01"},
                        {"accession": ""}, {"accession": "broken"}, {"accession": "0000000000-26-000001"},
                        {"accession": "0000002000-26-000000"}, {"accession": "0000002000-26-000001 "},
                        {"form": "10-Q"}, {"unit": "EUR"}, {"end": "2024-10-31"}):
                with self.subTest(year=i, bad=bad):
                    periods = deepcopy(years)
                    periods[i]["evidence"]["revenue"].update(bad)
                    omit = _sec_comparison_omissions({"history": periods}, AS_OF)
                    self.assertTrue({"revenue_growth", "revenue_cagr_3y", "revenue_cagr_5y",
                                     "revenue_growth_consistency", "operating_margin_change"} <= omit)
                    self.assertNotIn("operating_cash_growth", omit)
        # A valid annual duration can still overlap or miss the previous end.
        for start in ("2024-12-31", "2025-01-02"):
            periods = deepcopy(years)
            periods[0]["period_starts"]["operating_cash"] = start
            omit = _sec_comparison_omissions({"history": periods}, AS_OF)
            self.assertIn("operating_cash_growth", omit)
            self.assertNotIn("operating_income_growth", omit)

    def test_explicit_issuer_identity_matches_the_period_and_both_operands(self):
        raw = annual_metrics(self.db, CIK, AS_OF)
        periods = with_period_starts(self.db, CIK, raw["history"], AS_OF)
        base = {**raw, "history": periods, "period_starts": periods[0]["period_starts"], "cik": CIK}
        for i in (0, 1):
            for bad in ("0000002003", -1, 0, False, None, "2000 ", [2000], "00000002000"):
                with self.subTest(year=i, cik=bad):
                    item = deepcopy(base)
                    item["history"][i]["evidence"]["revenue"]["cik"] = bad
                    omit = _sec_comparison_omissions(item, AS_OF)
                    self.assertIn("revenue_growth", omit)
                    self.assertNotIn("operating_cash_growth", omit)
                    item["history"][i]["cik"] = bad
                    self.assertIn("operating_cash_growth", _sec_comparison_omissions(item, AS_OF))
                    self.assertIsNone(_sec_cash_view(item, {}, AS_OF)[0]["history"][i]["values"]["free_cash_flow"])
        for year in periods:
            year["cik"] = 2000
            year["evidence"]["operating_cash"]["cik"] = "2000"
            year["evidence"]["capex"]["cik"] = CIK
        self.assertNotIn("operating_cash_growth", _sec_comparison_omissions(base, AS_OF))
        self.assertEqual(_sec_cash_view(base, {}, AS_OF)[0]["values"]["free_cash_flow"], 50)
        periods[0]["evidence"]["capex"]["cik"] = 2003
        self.assertIsNone(_sec_cash_view(base, {}, AS_OF)[0]["values"]["free_cash_flow"])
        periods[1]["cik"] = 2003
        self.assertIn("revenue_growth", _sec_comparison_omissions({"history": periods}, AS_OF))

    def test_agent_accession_at_new_year_can_support_the_issuer(self):
        # A synthetic filing agent with a prior-year accession. The submitter
        # prefix is independent of the issuer key enforced by the facts query.
        self.db.execute("UPDATE financial_facts SET accession='0000001000-25-000001', filed_date='2026-01-02' "
                        "WHERE cik=? AND end_date='2025-12-31'", (CIK,))
        row, _, export = self.publish()
        self.assertEqual(float(export["growth_score"]), 71.7)
        self.assertEqual(row["selection"]["values"]["operating_margin"], .6)
        self.assertEqual(row["metrics"]["free_cash_flow"], 50)

    def test_invalid_accession_stops_fresh_publication_and_ranking(self):
        for accession in ("broken", "0000000000-26-000000"):
            with self.subTest(accession=accession):
                self.db.execute("UPDATE financial_facts SET accession=? WHERE cik=? AND end_date='2025-12-31'",
                                (accession, CIK))
                row, history, export = self.publish()
                self.assertEqual(history[0]["evidence"]["revenue"]["accession"], accession)
                self.assertEqual(history[0]["values"]["revenue"], 120)
                self.assertEqual(history[0]["values"]["capex"], 10)
                self.assertIsNone(history[0]["values"]["free_cash_flow"])
                self.assertEqual(history[1]["values"]["free_cash_flow"], 40)
                self.assertIsNone(row["metrics"]["free_cash_flow"])
                for key in ("operating_margin", "ev_ebitda", "debt_ebitda", "revenue_cagr_3y", "fcf"):
                    self.assertIsNone(row["selection"]["values"][key])
                self.assertEqual(export["free_cash_flow_usd"], "")
                self.assertEqual(export["growth_score"], "")
                self.assertNotIn("defaults", row["model"])
        for number in range(1, 6):
            self.issuer(f"PEER{number}", number)
        config = self.root / "accessions.json"
        config.write_text(json.dumps({"min_peers": 5, "strategies": {
            "growth": {"min_weight_coverage": 1, "weights": {
                "revenue_growth_1y": .5, "operating_margin": .25, "fcf_margin": .25}}}}))
        run = run_screens(self.db, config, AS_OF, self.root / "invalid.csv", self.caps)["runs"][0]
        with open(run["output"], newline="", encoding="utf-8") as file:
            ranked = {r["ticker"]: r for r in csv.DictReader(file)}
        self.assertEqual((ranked["TEST"]["score"], ranked["TEST"]["rank"]), ("", ""))
        self.assertEqual(json.loads(ranked["TEST"]["components_json"]), {})
        self.assertEqual(sorted(int(r["rank"]) for r in ranked.values() if r["rank"]), [1, 2, 3, 4, 5])
        for factor in json.loads(ranked["PEER1"]["components_json"]).values():
            self.assertEqual(factor["peers"], 5)

    def test_retained_transition_sales_cannot_seed_growth_or_model(self):
        # A transition period inside the raw selector's range, but too short
        # for annual comparisons. The standalone amount must still be visible.
        self.change(SALES, 2024, "2024-02-04", 30)
        row, history, export = self.publish()
        self.assertEqual(history[1]["values"]["revenue"], 30)
        self.assertEqual(history[1]["period_starts"]["revenue"], "2024-02-04")
        self.assertEqual(float(export["revenue_usd"]), 120)
        self.assertEqual(export["growth_score"], "")
        growth = row["screens"]["growth"]
        self.assertIsNone(growth["score"])
        self.assertIsNone(growth["signals"]["revenue_growth"])
        self.assertAlmostEqual(growth["signals"]["operating_cash_growth"], .2)
        self.assertEqual(row["model"]["defaults"]["revenue_growth"], .05)
        self.assertEqual(row["selection"]["values"]["operating_margin"], .6)
        for key in ("revenue_cagr_3y", "revenue_cagr_5y", "revenue_growth_consistency", "operating_margin_change"):
            self.assertIsNone(row["selection"]["values"][key])

    def test_ambiguous_start_and_longer_chain_only(self):
        # Two plausible 2021 starts for the exact same observation. This
        # breaks a five-year chain without invalidating the recent three.
        point = dict(start="2021-01-02", end="2021-12-31", filed="2022-02-10",
                     accn=CIK + "-22-000001", form="10-K", val=100)
        facts = {"cik": CIK, "facts": {"us-gaap": {SALES: {"units": {"USD": [point]}}}}}
        import_companyfacts(self.db, facts, meta(facts))
        row, history, export = self.publish()
        self.assertNotIn("revenue", history[4]["period_starts"])
        self.assertEqual(float(export["growth_score"]), 71.7)
        selection = row["selection"]["values"]
        self.assertIsNotNone(selection["revenue_cagr_3y"])
        self.assertIsNone(selection["revenue_cagr_5y"])
        self.assertIsNone(selection["revenue_growth_consistency"])

    def test_cash_and_operating_income_are_independent_secondary_signals(self):
        for cash_bad, income_bad, score in ((False, False, 71.7), (True, False, 58.3),
                                            (False, True, 71.7), (True, True, None)):
            with self.subTest(cash=cash_bad, income=income_bad):
                self.change(CASH, 2024, "2024-02-04" if cash_bad else "2024-01-01", 15 if cash_bad else 50)
                self.change(INCOME, 2024, "2024-02-04" if income_bad else "2024-01-01", 18 if income_bad else 72)
                row, history, export = self.publish()
                growth = row["screens"]["growth"]
                self.assertEqual(growth["score"], score)
                self.assertEqual(float(export["growth_score"]) if export["growth_score"] else None, score)
                self.assertAlmostEqual(growth["signals"]["revenue_growth"], .2)
                self.assertEqual(growth["signals"]["operating_cash_growth"] is None, cash_bad)
                self.assertEqual(growth["signals"]["operating_income_growth"] is None, income_bad)
                self.assertEqual(history[1]["values"]["operating_cash"], 15 if cash_bad else 50)
                self.assertEqual(row["selection"]["values"]["operating_margin_change"] is None, income_bad)
                self.assertEqual(row["selection"]["values"]["fcf_consistency"] is None, cash_bad)

    def test_cash_components_require_identical_starts_even_if_both_are_annual(self):
        for day in ("2025-01-02", "2025-01-15", "2025-02-04"):
            with self.subTest(day=day):
                self.change(PAYMENT, 2025, day, 10)
                row, history, export = self.publish()
                self.assertEqual(history[0]["period_starts"]["capex"], day)
                self.assertEqual(history[0]["values"]["capex"], 10)
                self.assertIsNone(history[0]["values"]["free_cash_flow"])
                self.assertIsNone(row["selection"]["values"]["fcf"])
                self.assertEqual(export["free_cash_flow_usd"], "")
                self.assertAlmostEqual(row["screens"]["growth"]["signals"]["operating_cash_growth"], .2)

    def test_ebitda_needs_matching_period_and_filing(self):
        for start, valid in (("2025-01-01", True), ("2025-01-02", False), ("2025-02-04", False)):
            with self.subTest(start=start):
                self.change(DA, 2025, start, 18)
                row, _, _ = self.publish()
                selection = row["selection"]["values"]
                self.assertEqual(selection["debt_ebitda"], .8 if valid else None)
                self.assertEqual(selection["ev_ebitda"], 4 if valid else None)
                self.assertEqual(selection["operating_margin"], .6)
                self.assertEqual(row["metrics"]["depreciation_amortization"], 18)
                self.assertEqual(row["model"]["defaults"]["ebitda_margin"], .75 if valid else 0)
        self.change(DA, 2025, "2025-01-01", 18)
        # A later comparative filing revises D&A alone. Its day is exclusive.
        amendment = dict(start="2025-01-01", end="2025-12-31", filed=AS_OF,
                         accn=CIK + "-26-000002", form="10-K/A", val=20)
        facts = {"cik": CIK, "facts": {"us-gaap": {DA: {"units": {"USD": [amendment]}}}}}
        import_companyfacts(self.db, facts, meta(facts))
        self.assertEqual(self.publish()[0]["selection"]["values"]["ev_ebitda"], 4)
        row, history, _ = self.publish("2026-03-02")
        self.assertIsNone(row["selection"]["values"]["ev_ebitda"])
        self.assertIsNone(row["selection"]["values"]["debt_ebitda"])
        self.assertEqual(history[0]["values"]["depreciation_amortization"], 20)
        self.assertEqual(row["selection"]["values"]["ev_sales"], 3)

    def test_invalid_net_income_cannot_seed_cash_conversion_yield_or_ffo_growth(self):
        self.change(NET, 2025, "2025-02-04", 40)
        row, _, export = self.publish()
        self.assertEqual(row["metrics"]["net_income"], 40)
        self.assertIsNone(row["selection"]["values"]["pe"])
        self.assertIsNone(row["screens"]["quality"]["signals"]["cash_conversion"])
        self.assertIsNone(row["screens"]["value"]["signals"]["earnings_yield"])
        self.assertEqual(export["value_score"], "")
        self.assertEqual(float(export["growth_score"]), 71.7)
        self.change(NET, 2025, "2025-01-01", 40)
        self.change(NET, 2024, "2024-02-04", 10)
        self.db.execute("UPDATE issuers SET sic='6798' WHERE cik=?", (CIK,))
        row, _, _ = self.publish()
        self.assertEqual(row["model"]["defaults"]["ffo_growth"], .03)

    def test_filter_before_peer_distribution_coverage_rank_and_export(self):
        # The last peer reports 1,000,000 times the dollars. Its valid rates
        # and percentile should match the other four controls.
        for number in range(1, 6):
            self.issuer(f"PEER{number}", number, scale=1_000_000 if number == 5 else 1)
        config = self.root / "screens.json"
        config.write_text(json.dumps({"min_peers": 5, "strategies": {
            "growth": {"min_weight_coverage": 1, "weights": {
                "revenue_growth_1y": .5, "operating_cash_growth": .5}},
            "value": {"min_weight_coverage": 1, "weights": {"ebitda_yield": 1}},
            "blend": {"min_weight_coverage": .6, "weights": {
                "ebitda_yield": .4, "operating_margin": .6}}}}))

        def rank(label):
            runs = run_screens(self.db, config, AS_OF, self.root / (label + ".csv"), self.caps)["runs"]
            results = {}
            for run in runs:
                with open(run["output"], newline="", encoding="utf-8") as file:
                    results[run["strategy"]] = {r["ticker"]: r for r in csv.DictReader(file)}
            return results

        saved = rank("original")
        self.change(SALES, 2024, "2024-02-04", 30)
        self.change(CASH, 2024, "2024-02-04", 15)
        self.change(DA, 2025, "2025-01-02", 18)
        row, _, _ = self.publish()
        for name in ("growth", "value", "blend"):
            historical = saved[name]["TEST"]
            screen = row["screens"][name]
            self.assertEqual(screen["run_id"], historical["run_id"])
            self.assertEqual(screen["score"], float(historical["score"]))
            self.assertEqual(screen["rank"], int(historical["rank"]))
            self.assertEqual(set(screen["components"]), {"operating_margin"} if name == "blend" else set())

        ranked = rank("fresh")
        for name in ("growth", "value"):
            excluded = ranked[name]["TEST"]
            self.assertEqual((excluded["rank"], excluded["score"]), ("", ""))
            self.assertEqual(excluded["reason"], "insufficient_factor_coverage")
            self.assertEqual(json.loads(excluded["components_json"]), {})
            self.assertEqual(sorted(int(r["rank"]) for r in ranked[name].values() if r["rank"]), [1, 2, 3, 4, 5])
            self.assertEqual(ranked[name]["PEER1"]["components_json"], ranked[name]["PEER5"]["components_json"])
            for item in json.loads(ranked[name]["PEER1"]["components_json"]).values():
                self.assertEqual((item["peers"], item["percentile"]), (5, 50))
        blend = ranked["blend"]["TEST"]
        self.assertEqual(float(blend["available_weight"]), .6)
        self.assertEqual(float(blend["score"]), 50)
        self.assertEqual(set(json.loads(blend["components_json"])), {"operating_margin"})
        factors = dict(self.db.execute(
            "SELECT factor,value FROM factor_values JOIN securities USING(security_id) "
            "WHERE run_id=? AND ticker='TEST'", (blend["run_id"],)))
        self.assertEqual(factors["operating_margin"], .6)
        self.assertTrue({"revenue_growth_1y", "revenue_cagr_3y", "revenue_cagr_5y",
                         "operating_cash_growth", "operating_margin_stability", "fcf_growth_1y",
                         "fcf_consistency", "ebitda_yield"}.isdisjoint(factors))
        row, _, export = self.publish()
        self.assertEqual(export["growth_score"], "")
        self.assertEqual(export["value_score"], "")
        self.assertEqual(float(export["blend_score"]), 50)
        self.assertIsNone(row["screens"]["growth"]["rank"])
        self.assertIsNone(row["screens"]["value"]["rank"])
        self.assertEqual(row["screens"]["blend"]["run_id"], blend["run_id"])
