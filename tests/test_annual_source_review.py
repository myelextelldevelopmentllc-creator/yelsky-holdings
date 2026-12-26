"""Recheck the selected annual lines against the retained SEC row and reporting scope."""
from copy import deepcopy
from datetime import date
import json
import unittest

from research.annual_source_review import bind_annual_observations
from research.database import import_companyfacts
from research.filing_notes import with_period_starts
from research.metrics import annual_metrics
from research.report import _sec_annual_view
from scripts.audits.issuer_evidence import annual
from test_pipeline import meta


class AnnualSourceReview(unittest.TestCase):
    def setUp(self):
        from test_annual_comparison_boundaries import AnnualComparisons
        self.case = AnnualComparisons()
        self.case.setUp()
        self.addCleanup(self.case.doCleanups)
        self.db = self.case.db
        self.cik = "0000002000"
        self.day = "2026-11-17"

    def publish(self):
        raw = annual_metrics(self.db, self.cik, self.day)
        original = deepcopy(raw)
        view, trailing, omit = _sec_annual_view(self.db, self.cik, self.day, raw, {})
        self.assertEqual(raw, original)
        return view

    def copy_point(self, *, amount="value_json", form="form", filed="filed_date",
                   tag="NetCashProvidedByUsedInOperatingActivities", start="start_date"):
        self.db.execute(f"""
            INSERT INTO financial_facts SELECT cik,taxonomy,tag,unit,{start},end_date,
            {amount},accession,{form},{filed},fiscal_year,fiscal_period,'copy',source_sha256
            FROM financial_facts WHERE cik=? AND tag=? AND end_date='2025-12-31'
        """, (self.cik, tag))

    def test_source_dates_and_metadata_never_include_arbitrary_cache_details(self):
        source = "https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip#CIK0000002000.json"
        self.db.execute("UPDATE sources SET url=?,retrieved_at='2026-12-21T15:00:22-05:00'", (source,))
        view = self.publish()
        record, = view["history"][0]["annual_sources"]
        self.assertEqual(record["event"], "member_extracted")
        self.assertEqual(record["recorded_at_utc"], "2026-12-21T20:00:22+00:00")
        self.assertIn("revenue", record["fields"])
        self.assertIn("cash", record["fields"])
        self.assertNotIn("free_cash_flow", record["fields"])
        self.assertNotIn("cache_path", json.dumps(view))
        self.assertNotIn("/tmp", json.dumps(view))
        for bad in (source.replace("2000", "2100"), source+"?data=PRIVATE_SENTINEL",
                    source.replace("www.sec.gov", "example.org")):
            self.db.execute("UPDATE sources SET url=?", (bad,))
            self.assertNotIn("annual_sources", self.publish()["history"][0])
        self.db.execute("UPDATE sources SET url=?,retrieved_at='2026-10-01'", (source,))
        self.assertNotIn("annual_sources", self.publish()["history"][0])

    def test_repeated_frame_does_not_stand_in_for_a_revision(self):
        self.copy_point()
        current = self.publish()
        self.assertEqual(current["values"]["free_cash_flow"], 50)
        receipt = current["history"][0]["evidence"]["operating_cash"]
        self.assertEqual(receipt["value"], 60)
        self.assertEqual(receipt["start"], "2025-01-01")
        self.assertEqual(receipt["end"], "2025-12-31")
        self.assertEqual(receipt["cik"], self.cik)
        self.assertNotIn("start", current["evidence"]["cash"])
        self.assertEqual(current, self.publish())
        self.db.execute("PRAGMA reverse_unordered_selects=ON")
        self.assertEqual(current, self.publish())

    def test_contradictory_amount_or_form_holds_only_affected_lines(self):
        for change in ({"amount": "'4'"}, {"amount": "'true'"}, {"form": "'10-K/A'"},
                       {"filed": "'2026-02-11'"}, {"start": "'2025-01-02'"}):
            with self.subTest(change=change):
                self.copy_point(**change)
                current = self.publish()
                self.assertEqual(current["history"][0]["annual_exclusions"]["operating_cash"],
                                 "conflicting_annual_observations")
                self.assertNotIn("operating_cash", current["values"])
                self.assertNotIn("operating_cash", current["evidence"])
                self.assertNotIn("free_cash_flow", current["values"])
                self.assertEqual(current["prior"]["free_cash_flow"], 40)
                self.assertEqual(current["values"]["revenue"], 120)
                self.db.execute("DELETE FROM financial_facts WHERE frame='copy'")

    def test_instant_conflict_does_not_hide_valid_cash_flow(self):
        self.copy_point(tag="CashAndCashEquivalentsAtCarryingValue", amount="'25'")
        current = self.publish()
        self.assertNotIn("cash", current["values"])
        self.assertEqual(current["values"]["free_cash_flow"], 50)

    def test_later_publication_cannot_rewrite_earlier_view(self):
        prior = self.publish()
        self.copy_point(amount="'0'", filed="'2026-11-17'")
        self.assertEqual(self.publish(), prior)
        self.day = "2026-11-18"
        self.assertNotIn("operating_cash", self.publish()["evidence"])

    def test_detached_column_cannot_create_an_observation(self):
        original = annual_metrics(self.db, self.cik, self.day)
        history = with_period_starts(self.db, self.cik, original["history"], self.day)
        history[0]["values"]["cash"] = 13
        view = bind_annual_observations(self.db, self.cik, self.day, history)
        self.assertNotIn("cash", view[0]["values"])
        self.assertIn("cash", history[0]["values"])
        with self.assertRaises(ValueError):
            bind_annual_observations(self.db, "0", self.day, history)

    def test_amount_and_receipt_agree_in_issuer_and_year_rows(self):
        item, history, _ = self.case.publish()
        annual(item, history, date.fromisoformat(self.day))
        for key, patch in [("cash", {"start": "2025-01-01"}), ("cash", {"unit": "EUR"}),
                           ("revenue", {"value": 121}), ("revenue", {"value": True}),
                           ("net_income", {"cik": "0000002201"})]:
            with self.subTest(key=key, patch=patch):
                changed = deepcopy(history)
                changed[0]["evidence"][key].update(patch)
                with self.assertRaises(ValueError):
                    annual({**item, "evidence": changed[0]["evidence"]}, changed, date.fromisoformat(self.day))

    def test_quarantine_impossible_retrieval_dates_and_secret_metadata(self):
        url = "https://data.sec.gov/api/xbrl/companyfacts/CIK0000002000.json"
        self.db.execute("UPDATE sources SET url=?,retrieved_at='2026-01-01T00:00:00Z'", (url,))
        self.assertNotIn("annual_sources", self.publish()["history"][0])
        self.db.execute("UPDATE sources SET retrieved_at='2026-03-01T11:30:00Z'")
        item, history, _ = self.case.publish()
        cutoff = date.fromisoformat(self.day)
        annual(item, history, cutoff)
        for patch in ({"url": url+"?key=PRIVATE_SENTINEL"}, {"cache_path": "PRIVATE_SENTINEL"},
                      {"event": "member_extracted"}, {"fields": ["operating_cash", "operating_cash"]},
                      {"member_sha256": "invalid"}, {"recorded_at_utc": "2024-11-01T00:00:00+00:00"}):
            changed = deepcopy(history)
            changed[1]["annual_sources"][0].update(patch)
            with self.assertRaises(ValueError):
                annual(item, changed, cutoff)

    def test_disputed_cash_invalidates_saved_factor_but_not_saved_run_or_other_metrics(self):
        from research.screening import run_screens
        from test_annual_comparison_boundaries import AS_OF
        for n in range(1, 6):
            self.case.issuer("PEER"+str(n), n)
        config = self.case.root / "cohorts.json"
        config.write_text(json.dumps({"min_peers": 5, "strategies": {
            "quality": {"min_weight_coverage": 1, "weights": {"cash_conversion": 1}},
            "growth": {"min_weight_coverage": 1, "weights": {"operating_margin": 1}}}}))
        run_screens(self.db, config, AS_OF, self.case.root / "saved.csv", self.case.caps)
        first = self.case.publish()[0]["screens"]
        self.assertIsNotNone(first["quality"]["score"])
        self.copy_point(amount="'5000'")
        current, history, exported = self.case.publish()
        quality = current["screens"]["quality"]
        self.assertIsNone(quality["score"])
        self.assertIsNone(quality["rank"])
        self.assertEqual(quality["run_id"], first["quality"]["run_id"])
        self.assertEqual(quality["reason"], "conflicting_annual_observations")
        self.assertNotIn("cash_conversion", quality["components"])
        self.assertEqual(exported["quality_score"], "")
        self.assertEqual(current["screens"]["growth"]["score"], first["growth"]["score"])
        self.assertEqual(current["screens"]["growth"]["rank"], first["growth"]["rank"])
        annual(current, history, date.fromisoformat(AS_OF))
        raw = annual_metrics(self.db, self.cik, self.day)
        _, trailing, _ = _sec_annual_view(self.db, self.cik, self.day, raw, {
            "status": "available", "operating_cash": 70, "capex": 10, "free_cash_flow": 60})
        self.assertEqual(trailing["status"], "unavailable")
        for field in ("operating_cash", "capex", "free_cash_flow"):
            self.assertIsNone(trailing[field])
        self.db.execute("DELETE FROM financial_facts WHERE frame='copy'")
        self.assertEqual(self.case.publish()[0]["screens"]["quality"], first["quality"])

    def test_published_statement_amounts_in_dollars(self):
        # Source-selected observations from the two 10-Ks cited in
        # docs/ANNUAL_SOURCE_REVIEW.md. The database here is disposable.
        for cik, start, end, filed, acc, figures, expected in [
            ("0000789019", "2025-07-01", "2026-06-30", "2026-07-29", "0001193125-26-323660",
             (331839, 133749, 758376, 182935, 115948), 66987),
            ("0000320193", "2025-09-28", "2026-09-26", "2026-11-03", "0000320193-26-000026",
             (478834, 132175, 404548, 145097, 9041), 136056)
        ]:
            self.cik = cik
            observations = {}
            for key, value in zip(["RevenueFromContractWithCustomerExcludingAssessedTax", "NetIncomeLoss",
                                   "Assets", "NetCashProvidedByUsedInOperatingActivities",
                                   "PaymentsToAcquirePropertyPlantAndEquipment"], figures, strict=True):
                point = dict(end=end, form="10-K", accn=acc, filed=filed, val=value*1_000_000)
                if key != "Assets":
                    point["start"] = start
                observations[key] = {"units": {"USD": [point]}}
            payload = {"cik": cik, "facts": {"us-gaap": observations}}
            import_companyfacts(self.db, payload, meta(payload))
            self.day = filed
            self.assertEqual(self.publish()["history"], [])
            self.day = "2026-12-25"
            view = self.publish()
            self.assertEqual(view["values"]["free_cash_flow"], expected * 1_000_000)
            self.assertEqual(view["evidence"]["assets"]["cik"], cik)
            self.assertEqual(view["evidence"]["assets"]["accession"], acc)
            self.assertEqual(view["evidence"]["revenue"]["value"], figures[0] * 1_000_000)
