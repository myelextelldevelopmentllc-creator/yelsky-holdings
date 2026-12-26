"""Published sales must follow a supported statement scope, including comparatives."""
from copy import deepcopy
import csv
from datetime import date
import json
from pathlib import Path
import tempfile
import unittest

from research.database import connect, import_companyfacts, import_submissions
from research.metrics import annual_metrics
from research.report import _sec_annual_view, build_report
from research.screening import run_screens
from scripts.audits.issuer_evidence import annual
from test_pipeline import meta


AS_OF = "2026-12-25"
CHE = "0000019584"
SALES = "Revenues"
CONTRACT = "RevenueFromContractWithCustomerExcludingAssessedTax"
OP = "OperatingIncomeLoss"
NET = "NetIncomeLoss"
# USD thousands. Original SEC statement links and scope are in docs/SALES_SCOPE.md.
TOTAL = [2529978, 2431287, 2264417, 2134963, 2139261, 2079583]
OPERATING = [338246, 366493, 340569, 343496, 343038, 389680]
NET_INCOME = [265238, 301999, 272509, 249624, 268550, 319466]
SEGMENT = [None, 1530978, 1315065, 1201564, 1261246, 1334667]
EDITIONS = [("2026-02-27", "0001562762-26-000020"),
            ("2025-02-28", "0001562762-25-000038"),
            ("2024-02-29", "0001562762-24-000045"),
            ("2023-02-27", "0001562762-23-000057")]


class SalesScope(unittest.TestCase):
    def setUp(self):
        self.db = connect(":memory:")
        self.addCleanup(self.db.close)
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.db.execute("INSERT INTO listing_snapshots VALUES(?,?,?,?,?,?,?)",
                        ("sales", AS_OF, "report", "sales", "controls", "", ""))
        self.issuer(CHE, "CHE")

    def issuer(self, cik, ticker, scale=1000):
        issuer = {"cik": cik, "name": ticker, "sic": "8082"}
        import_submissions(self.db, issuer, meta(issuer))
        self.db.execute("INSERT INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)",
                        ("sales", ticker, "N", ticker, "N", "N", "sec_issuer", "test", cik, "test"))
        tags = {}
        for i, (filed, accession) in enumerate(EDITIONS):
            for j in range(i, i + 3):
                year = 2025 - j
                values = {SALES: TOTAL[j], OP: OPERATING[j], NET: NET_INCOME[j]}
                if i:
                    values[CONTRACT] = SEGMENT[j]
                if not j:
                    values.update(NetCashProvidedByUsedInOperatingActivities=388272,
                                  PaymentsToAcquirePropertyPlantAndEquipment=62795)
                for tag, value in values.items():
                    fact = dict(start=f"{year}-01-01", end=f"{year}-12-31", filed=filed,
                                accn=accession, form="10-K", val=value * scale)
                    tags.setdefault(tag, {"units": {"USD": []}})["units"]["USD"].append(fact)
        facts = {"cik": cik, "facts": {"us-gaap": tags}}
        import_companyfacts(self.db, facts, meta(facts))

    def report(self, cutoff=AS_OF):
        result = build_report(self.db, self.root / "index.html", cutoff, external_data=True)
        rows = json.loads((self.root / "index-data/chunk-0000.json").read_text())["rows"]
        row = next(r for r in rows if r["ticker"] == "CHE")
        history = json.loads((self.root / row["history_path"]).read_text())["history"]
        with open(result["csv"], newline="", encoding="utf-8") as stream:
            export = next(r for r in csv.DictReader(stream) if r["ticker"] == "CHE")
        return row, history, export

    def view(self, cik=CHE, cutoff=AS_OF):
        original = annual_metrics(self.db, cik, cutoff)
        before = deepcopy(original)
        view, _, omit = _sec_annual_view(self.db, cik, cutoff, original, {})
        self.assertEqual(original, before)
        return view, omit

    def test_comparative_statement_chain_and_receipts(self):
        original = annual_metrics(self.db, CHE, AS_OF)
        self.assertEqual(original["prior"]["revenue"], 1530978000)
        row, history, _ = self.report()
        records = annual(row, history, date.fromisoformat(AS_OF))
        self.assertEqual(records[CHE, "2024-12-31", "revenue"][0], 2431287000)
        self.assertEqual(annual_metrics(self.db, CHE, AS_OF), original)
        self.assertEqual([y["values"]["revenue"] for y in history], [v * 1000 for v in TOTAL])
        for j, year in enumerate(history):
            self.assertEqual(year["period_starts"]["revenue"], f"{2025-j}-01-01")
            self.assertEqual(year["evidence"]["revenue"]["tag"], SALES)
            self.assertEqual(year["evidence"]["revenue"]["accession"], EDITIONS[max(0, j-2)][1])
            if j:
                review = year["revenue_review"]
                self.assertEqual(review["status"], "aligned")
                self.assertEqual(review["reason"], "comparative_edition")
                self.assertTrue(any(f["tag"] == CONTRACT and f["value"] == SEGMENT[j]*1000
                                    and f["cik"] == CHE for f in review["observations"]))
        self.assertNotIn("revenue_review", row)
        growth = TOTAL[0]/TOTAL[1]-1
        self.assertAlmostEqual(row["screens"]["growth"]["signals"]["revenue_growth"], growth)
        self.assertAlmostEqual(row["model"]["defaults"]["revenue_growth"], growth)
        selection = row["selection"]["values"]
        self.assertAlmostEqual(selection["operating_margin_change"], OPERATING[0]/TOTAL[0]-OPERATING[1]/TOTAL[1])
        self.assertAlmostEqual(selection["revenue_growth_consistency"], .8)
        self.assertAlmostEqual(selection["revenue_cagr_3y"], (TOTAL[0]/TOTAL[3])**(365.25/1096)-1)
        self.assertAlmostEqual(selection["revenue_cagr_5y"], (TOTAL[0]/TOTAL[5])**(365.25/1826)-1)

    def test_no_lookahead_or_automatic_tag_priority(self):
        row, history, export = self.report(EDITIONS[0][0])
        records = annual(row, history, date.fromisoformat(EDITIONS[0][0]))
        self.assertNotIn((CHE, "2024-12-31", "revenue"), records)
        self.assertIsNone(row["metrics"].get("revenue"))
        self.assertIsNone(history[0]["values"].get("revenue"))
        self.assertEqual(row["revenue_review"], history[0]["revenue_review"])
        self.assertEqual(row["revenue_review"]["status"], "withheld")
        self.assertEqual(row["revenue_review"]["reason"], "unresolved_scope")
        self.assertEqual({f["accession"] for f in row["revenue_review"]["observations"]}, {EDITIONS[1][1]})
        self.assertEqual(export["revenue_usd"], "")
        self.assertIsNone(row["screens"]["growth"]["signals"]["revenue_growth"])
        self.assertIsNone(row["selection"]["values"]["operating_margin"])
        self.assertIn("revenue", row["missing"])
        self.assertEqual(row["metrics"]["operating_income"], 366493000)
        view, _ = self.view(cutoff="2026-02-28")
        self.assertEqual(view["prior"]["revenue"], 2431287000)

    def test_unproved_comparatives_and_recasts_do_not_cross_gaps(self):
        for tag, mutation in [
                (SALES, "start_date='2024-01-02'"),
                (SALES, "value_json='123000000'"),
                (SALES, "accession='broken'"),
                (SALES, "form='10-K/A'"),
                (SALES, "filed_date='2026-12-25'"),
                (SALES, "unit='EUR'"),
                (SALES, "taxonomy='ifrs-full'"),
                (NET, "filed_date='2026-02-26'"),
                (OP, "accession='0001562762-26-000099'")]:
            with self.subTest(tag=tag, mutation=mutation):
                self.db.execute("SAVEPOINT change")
                try:
                    self.db.execute("UPDATE financial_facts SET " + mutation +
                                    " WHERE tag=? AND end_date='2024-12-31' AND accession=?",
                                    (tag, EDITIONS[0][1]))
                    view, omit = self.view()
                    self.assertIsNone(view["prior"].get("revenue"))
                    self.assertIn("revenue_growth", omit)
                    self.assertIn("revenue_cagr_3y", omit)
                    self.assertEqual(view["values"]["free_cash_flow"], 325477000)
                    self.assertEqual(view["prior"]["net_income"], 301999000)
                finally:
                    self.db.execute("ROLLBACK TO change")
                    self.db.execute("RELEASE change")

    def test_missing_totals_cannot_promote_a_stale_segment(self):
        self.db.execute("DELETE FROM financial_facts WHERE tag=? AND end_date<'2025-12-31'", (SALES,))
        row, history, export = self.report()
        self.assertIsNone(history[1]["values"].get("revenue"))
        self.assertIsNone(history[2]["values"].get("revenue"))
        self.assertEqual(history[1]["revenue_review"]["observations"][0]["value"], 1530978000)
        self.assertEqual(export["growth_score"], "")
        self.assertIsNone(row["selection"]["values"]["operating_margin_change"])

    def test_a_tag_change_alone_cannot_replace_or_hide_regular_sales(self):
        self.db.execute("DELETE FROM financial_facts WHERE tag=? AND end_date<'2025-12-31'", (SALES,))
        self.db.execute("DELETE FROM financial_facts WHERE accession=? AND end_date<'2025-12-31'",
                        (EDITIONS[0][1],))
        view, omit = self.view()
        self.assertEqual(view["prior"]["revenue"], 1530978000)
        self.assertNotIn("revenue_review", view["history"][1])
        self.assertIn("revenue_growth", omit)

    def test_earlier_editions_require_identical_overlapping_annual_sales(self):
        self.db.execute("DELETE FROM financial_facts WHERE tag=? AND end_date='2023-12-31' AND accession=?",
                        (SALES, EDITIONS[1][1]))
        view, omit = self.view()
        self.assertEqual(view["prior"]["revenue"], 2431287000)
        self.assertNotIn("revenue_growth", omit)
        self.assertIsNone(view["history"][3]["values"].get("revenue"))
        self.assertIn("revenue_cagr_3y", omit)
        self.assertIn("revenue_cagr_5y", omit)

    def test_repeated_frames_vs_conflicting_observations(self):
        self.db.execute("INSERT INTO financial_facts SELECT cik,taxonomy,tag,unit,start_date,end_date,"
                        "value_json,accession,form,filed_date,fiscal_year,fiscal_period,'duplicate',source_sha256 "
                        "FROM financial_facts WHERE tag=? AND end_date='2024-12-31' AND accession=?",
                        (SALES, EDITIONS[0][1]))
        view, _ = self.view()
        self.assertEqual(view["prior"]["revenue"], 2431287000)
        for amount in ("999", "false", "null", "1e999"):
            with self.subTest(amount=amount):
                self.db.execute("UPDATE financial_facts SET value_json=? WHERE frame='duplicate'", (amount,))
                view, omit = self.view()
                self.assertIsNone(view["prior"].get("revenue"))
                self.assertIn("revenue_growth", omit)

    def test_issuer_scale_and_amount_order_do_not_select_scope(self):
        self.issuer("0000005000", "ALT", scale=1)
        self.db.execute("UPDATE financial_facts SET value_json='8000000000' WHERE tag=? AND cik=?",
                        (CONTRACT, "0000005000"))
        view, _ = self.view("0000005000")
        self.assertEqual(view["prior"]["revenue"], 2431287)
        self.assertAlmostEqual(view["values"]["revenue"]/view["prior"]["revenue"], TOTAL[0]/TOTAL[1])
        self.db.execute("DELETE FROM financial_facts WHERE tag=? AND cik=?", (CONTRACT, "0000005000"))
        view, _ = self.view("0000005000")
        self.assertTrue(all("revenue_review" not in p for p in view["history"]))

    def screen(self):
        config = self.root / "sales.json"
        weights = {"revenue_growth_1y": .4, "revenue_cagr_3y": .2,
                   "revenue_cagr_5y": .2, "operating_margin_stability": .2}
        config.write_text(json.dumps({"min_peers": 5, "strategies": {
            "growth": {"min_weight_coverage": 1, "weights": weights}}}))
        run = run_screens(self.db, config, AS_OF, self.root / "scores.csv")["runs"][0]
        return run["run_id"]

    def scored(self, run):
        return tuple(self.db.execute(
            "SELECT rank, score, components_json FROM screen_results JOIN securities USING(security_id) "
            "WHERE run_id=? AND ticker='CHE'", (run,)).fetchone())

    def test_preserve_saved_rank_but_omit_stale_components(self):
        for n in range(5):
            self.issuer(f"{n+3000:010d}", f"P{n}", n+1)
        self.db.execute("UPDATE listing_observations SET classification='candidate_common'")
        run = self.screen()
        original = self.scored(run)
        self.assertAlmostEqual(json.loads(original[2])["revenue_growth_1y"]["value"], TOTAL[0]/SEGMENT[1]-1)
        self.db.execute("UPDATE listing_observations SET classification='sec_issuer'")
        row, _, _ = self.report()
        growth = row["screens"]["growth"]
        self.assertEqual((growth["rank"], growth["score"]), original[:2])
        self.assertEqual(growth["components"], {})
        self.assertEqual(self.scored(run), original)
        self.assertAlmostEqual(growth["signals"]["revenue_growth"], TOTAL[0]/TOTAL[1]-1)

    def test_fresh_peers_and_export_share_the_new_observations(self):
        for n in range(6):
            self.issuer(f"{n+3000:010d}", f"P{n}", n+1)
        self.db.execute("UPDATE financial_facts SET start_date='2024-01-02' "
                        "WHERE cik='0000003000' AND tag=? AND end_date='2024-12-31' AND accession=?",
                        (SALES, EDITIONS[0][1]))
        run = self.screen()
        rank, _, stored = self.scored(run)
        self.assertIsNotNone(rank)
        component = json.loads(stored)["revenue_growth_1y"]
        self.assertAlmostEqual(component["value"], TOTAL[0]/TOTAL[1]-1)
        self.assertEqual(component["peers"], 6)
        row, _, _ = self.report()
        self.assertEqual(row["screens"]["growth"]["components"], json.loads(stored))
        with (self.root / "scores_growth.csv").open() as stream:
            rows = {r["ticker"]: r for r in csv.DictReader(stream)}
        self.assertEqual(json.loads(rows["CHE"]["components_json"]), json.loads(stored))
        self.assertEqual(rows["P0"]["rank"], "")
        self.assertEqual(rows["P0"]["reason"], "insufficient_factor_coverage")
