"""Real 3M annual statement columns plus explicit, synthetic ranking controls."""
from copy import deepcopy
import csv
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from research.comparability import presentation_exclusions
from research.database import connect, import_companyfacts, import_submissions
from research.report import _sec_comparison_omissions, build_report
from research.screening import run_screens
from test_pipeline import meta


CIK = "0000066740"
AS_OF = "2026-12-25"
# 10-K annual statement, USD millions. See docs/ANNUAL_SCOPE_TRANSITIONS.md.
ANNUALS = [
    (2025, "2026-02-03", "26-000014", 24948, 4629, 3250),
    (2024, "2026-02-03", "26-000014", 24575, 4822, 4173),
    (2023, "2026-02-03", "26-000014", 24610, -10689, -6995),
    (2022, "2025-02-05", "25-000006", 26161, 4369, 5777),
    (2021, "2023-02-08", "23-000014", 35355, 7369, 5921),
    (2020, "2023-02-08", "23-000014", 32184, 7161, 5449),
]
TAGS = {"revenue": "RevenueFromContractWithCustomerExcludingAssessedTax",
        "operating_income": "OperatingIncomeLoss", "net_income": "NetIncomeLoss"}
INVALID = {"revenue_cagr_5y", "revenue_growth_consistency", "operating_margin_stability"}


def column(year, filed, accession, *amounts):
    return dict(period_end=f"{year}-12-31",
                values={line: value * 1_000_000 for line, value in zip(TAGS, amounts)},
                evidence={line: dict(tag=tag, filed=filed, accession=f"{CIK}-{accession}",
                                     start=f"{year}-01-01") for line, tag in TAGS.items()})


class ScopeTest(unittest.TestCase):
    def test_reports_preserved_and_only_spanning_windows_excluded(self):
        years = [column(*entry) for entry in ANNUALS]
        before = deepcopy(years)
        changes = {}
        omitted = _sec_comparison_omissions(dict(cik=66740, history=years), AS_OF, changes=changes)
        self.assertEqual(set(changes), INVALID)
        self.assertTrue(INVALID <= omitted)
        self.assertTrue({"revenue_cagr_3y", "revenue_growth_1y", "operating_margin_change",
                         "operating_income_growth", "net_income_growth"}.isdisjoint(omitted))
        self.assertEqual(years, before)
        self.assertEqual(presentation_exclusions("0000789019", years, AS_OF), {})
        self.assertEqual(presentation_exclusions(CIK, years, "2025-02-05"), {})
        self.assertEqual(changes["revenue_cagr_5y"]["periods"], ["2022-12-31", "2021-12-31"])
        short = _sec_comparison_omissions(dict(cik=CIK, history=years[3:]), AS_OF)
        self.assertTrue({"revenue_growth_1y", "operating_margin_change", "operating_income_growth"} <= short)
        self.assertNotIn("net_income_growth", short)

    def test_original_vintages_and_represented_columns(self):
        original = column(2022, "2023-02-08", "23-000014", 34229, 6539, 5777)
        years = [column(*entry) for entry in ANNUALS]
        self.assertEqual(presentation_exclusions(CIK, [original, years[4]], AS_OF), {})
        self.assertEqual(presentation_exclusions(CIK, years[2:4], AS_OF), {})
        for left, right in ((years[2], original), (years[3], years[4])):
            self.assertIn("revenue_growth", presentation_exclusions(CIK, [left, right], AS_OF))
        # A newer publication can repeat an original value in its notes.
        later = column(2022, "2025-03-01", "25-000099", 34229, 6539, 5777)
        self.assertIn("revenue_growth", presentation_exclusions(CIK, [years[2], later], AS_OF))
        # Do not attribute an original value to the reviewed new column.
        mismatch = column(2022, "2025-02-05", "25-000006", 34229, 6539, 5777)
        self.assertIn("revenue_growth", presentation_exclusions(CIK, [mismatch, years[4]], AS_OF))
        bad = deepcopy(years[3])
        bad["values"]["operating_income"] = 1
        differences = presentation_exclusions(CIK, [years[2], bad], AS_OF)
        self.assertNotIn("revenue_growth", differences)
        self.assertIn("operating_income_growth", differences)

    def test_known_accession_rejects_changed_dates_ends_and_fiscal_starts(self):
        first = column(2023, "2024-02-07", "24-000016", 32681, -9128, -6995)
        second = column(2022, "2024-02-07", "24-000016", 34229, 6539, 5777)
        expected = {"operating_income_growth", "revenue_growth_1y", "net_income_growth"}
        for field, wrong in (("filed", "2024-02-08"), ("filed", "2024-01-01"),
                             ("form", "10-K/A"), ("start", "2022-01-02")):
            changed = deepcopy(second)
            for receipt in changed["evidence"].values():
                receipt[field] = wrong
            with self.subTest(field=field, wrong=wrong):
                self.assertTrue(expected <= _sec_comparison_omissions(
                    dict(cik=CIK, history=[first, changed]), "2024-02-09"))
        attributed = deepcopy(first)
        for receipt in attributed["evidence"].values():
            receipt.update(accession="0000066740-26-000014", filed="2026-02-03")
        bad = _sec_comparison_omissions(dict(cik=CIK, history=[attributed, second]), AS_OF)
        self.assertTrue({"operating_income_growth", "revenue_growth_1y"} <= bad)
        self.assertNotIn("net_income_growth", bad)
        # Both periods have genuine values. Neither was knowable through the
        # 2024 annual filing if that filing date has been moved into January.
        wrong = [column(*a) for a in ANNUALS[2:4]]
        for year in wrong:
            for receipt in year["evidence"].values():
                receipt.update(accession="0000066740-25-000006", filed="2025-01-01")
        changes = {}
        self.assertTrue(expected <= _sec_comparison_omissions(
            dict(cik=CIK, history=wrong), "2025-02-04", changes=changes))
        self.assertEqual(changes, {})

    def test_endpoint_and_amendment_amounts_stay_specific_to_their_line(self):
        years = [column(*entry) for entry in ANNUALS]
        for i in (0, 1, 2, 3, 4, 5):
            history = deepcopy(years[max(i-1, 0):max(i-1, 0)+2])
            history[int(i > 0)]["values"]["revenue"] = 123_000_000
            result = _sec_comparison_omissions(dict(cik=CIK, history=history), AS_OF)
            self.assertIn("revenue_growth_1y", result)
            self.assertNotIn("net_income_growth", result)
        amended = [column(2023, "2025-07-02", "25-999001", 123, -10689, -6995),
                   column(2022, "2025-07-02", "25-999001", 26161, 4369, 5777)]
        result = _sec_comparison_omissions(dict(cik=CIK, history=amended), AS_OF)
        self.assertIn("revenue_growth", result)
        self.assertNotIn("operating_income_growth", result)
        years[1]["values"]["net_income"] += 1
        result = _sec_comparison_omissions(dict(cik=CIK, history=years), AS_OF)
        self.assertIn("net_income_growth", result)
        self.assertNotIn("revenue_growth_1y", result)
        self.assertNotIn("operating_income_growth", result)

    def test_conflicting_filing_days_and_absent_amounts(self):
        years = [column(*entry) for entry in ANNUALS]
        expected = {"operating_income_growth", "revenue_growth_1y", "net_income_growth"}
        for key, metric in zip(TAGS, ("revenue_growth_1y", "operating_income_growth", "net_income_growth")):
            faulty = deepcopy(years)
            faulty[0]["evidence"][key]["filed"] = "2026-02-02"
            omit = _sec_comparison_omissions(dict(cik=CIK, history=faulty), AS_OF)
            self.assertTrue(expected <= omit)
            for value in (None, True, float("inf"), "123"):
                missing = deepcopy(years)
                missing[0]["values"][key] = value
                omit = _sec_comparison_omissions(dict(cik=CIK, history=missing), AS_OF)
                self.assertEqual(expected & omit, {metric})
            missing = deepcopy(years)
            del missing[0]["values"][key]
            omit = _sec_comparison_omissions(dict(cik=CIK, history=missing), AS_OF)
            self.assertEqual(expected & omit, {metric})

    def test_unknown_early_edition_never_tests_against_future_amounts(self):
        original = column(2024, "2025-02-05", "25-000006", 24575, 4822, 4173)
        decisions = []
        for amount in (1, 24948):
            early = column(2025, "2026-01-28", "26-999999", amount, 4629, 3250)
            changes = {}
            omit = _sec_comparison_omissions(dict(cik=CIK, history=[early, original]),
                                             "2026-02-03", changes=changes)
            decisions.append((omit, changes))
            self.assertTrue({"operating_income_growth", "revenue_growth_1y", "net_income_growth"} <= omit)
        self.assertEqual(decisions[0], decisions[1])

    def test_saved_and_fresh_percentiles_csv_and_retained_receipts(self):
        db = connect(":memory:")
        self.addCleanup(db.close)
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        db.execute("INSERT INTO listing_snapshots VALUES(?,?,?,?,?,?,?)",
                   ("scope", AS_OF, "test", "test", "test", "", ""))
        # Five artificial issuers are cohort controls only.
        for i in range(6):
            cik = f"{9000000000+i:010d}" if i else CIK
            symbol = f"CONTROL{i}" if i else "MMM"
            issuer = {"cik": cik, "name": symbol, "sic": "3841"}
            import_submissions(db, issuer, meta(issuer))
            db.execute("INSERT INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)",
                       ("scope", symbol, "N", symbol, "N", "N", "sec_issuer", "test", cik, "test"))
            data = {}
            for entry in ANNUALS:
                year = column(*entry)
                for line, tag in TAGS.items():
                    stamp = year["evidence"][line]
                    fact = dict(start=stamp["start"], end=year["period_end"], filed=stamp["filed"],
                                accn=cik+stamp["accession"][10:], form="10-K",
                                val=year["values"][line] if not i else 20 * i + entry[0])
                    data.setdefault(tag, {"units": {"USD": []}})["units"]["USD"].append(fact)
            facts = {"cik": cik, "facts": {"us-gaap": data}}
            import_companyfacts(db, facts, meta(facts))
        config = root / "screens.json"
        config.write_text(json.dumps({"min_peers": 5, "strategies": {
            "growth": {"min_weight_coverage": 1, "weights": {"revenue_cagr_5y": 1}},
            "quality": {"min_weight_coverage": 1, "weights": {"revenue_cagr_3y": 1}}}}))
        caps = root / "caps.csv"
        caps.write_text("ticker,as_of,market_cap_usd\n")

        def report():
            result = build_report(db, root / "index.html", AS_OF, caps, external_data=True)
            rows = json.loads((root / "index-data/chunk-0000.json").read_text())["rows"]
            with open(result["csv"], newline="", encoding="utf8") as file:
                export = list(csv.DictReader(file))
            return {r["ticker"]: r for r in rows}, export

        runs = run_screens(db, config, AS_OF, root / "out.csv", caps)["runs"]
        run = next(r for r in runs if r["strategy"] == "growth")
        with open(run["output"], newline="", encoding="utf8") as file:
            ranking = {row["ticker"]: row for row in csv.DictReader(file)}
        self.assertEqual(ranking["MMM"]["score"], "")
        peer = json.loads(ranking["CONTROL1"]["components_json"])
        self.assertEqual(peer["revenue_cagr_5y"]["peers"], 5)
        rows, _ = report()
        mmm = rows["MMM"]
        self.assertEqual(set(mmm["comparison_exclusions"]), INVALID)
        self.assertEqual(mmm["selection"]["values"]["revenue_cagr_5y"], None)
        self.assertIsNone(mmm["selection"]["values"]["revenue_growth_consistency"])
        self.assertAlmostEqual(mmm["selection"]["values"]["revenue_cagr_3y"], -.015697248238648265)
        self.assertIsNotNone(rows["CONTROL1"]["screens"]["growth"]["score"])
        # Simulate importing a pre-fix run. Keep it in the database but
        # withhold the stale distribution from HTML, scenarios and CSV.
        db.execute("UPDATE screen_results SET score=88,rank=1,components_json=? WHERE run_id=? "
                   "AND security_id=(SELECT security_id FROM securities WHERE ticker='MMM')",
                   (json.dumps({"revenue_cagr_5y": {"value": -.049666334103652954}}), run["run_id"]))
        rows, export = report()
        for row in rows.values():
            growth = row["screens"]["growth"]
            self.assertIsNone(growth["score"])
            self.assertIsNone(growth["rank"])
            self.assertEqual(growth["components"], {})
            self.assertEqual(growth["reason"], "changed_statement_scope")
            self.assertIsNotNone(row["screens"]["quality"]["score"])
        self.assertTrue(all(row["growth_score"] == "" and row["quality_score"] for row in export))
        self.assertEqual(db.execute("SELECT COUNT(*) FROM screen_results WHERE run_id=? AND score=88",
                                    (run["run_id"],)).fetchone()[0], 1)
        archived = json.loads((root / mmm["history_path"]).read_text())["history"]
        self.assertEqual([y["values"]["revenue"] for y in archived], [r[3]*1e6 for r in ANNUALS])
