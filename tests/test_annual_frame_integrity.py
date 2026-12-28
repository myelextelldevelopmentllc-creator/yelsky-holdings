"""A frame label cannot reconcile contradictory SEC forms for one annual fact."""
import json
from itertools import permutations
import unittest

from research.database import connect, import_companyfacts
from research.screening import run_screens
from test_pipeline import meta
from test_sec_fact_versions import ACCESSION, SOURCE, load, read


class AnnualFrameIntegrity(unittest.TestCase):
    def test_conflicting_form_with_same_receipt_withholds_only_the_affected_line(self):
        # Virco FY2026 from the existing reviewed extract. The second form is
        # an adverse control, not an assertion about that issuer's filings.
        for field in ("capex", "operating_cash", "cash", "net_income"):
            other = {"form": "10-Q", "frame": "CY2025", "filed": "2026-04-09"}
            for points in permutations(({}, other)):
                with self.subTest(field=field, points=points), connect(":memory:") as db:
                    self.addCleanup(db.close)
                    load(db, field, points)
                    initial = read(db, "2026-04-09")
                    self.assertEqual(initial["values"]["free_cash_flow"], -6_695_000)
                    self.assertEqual(initial["evidence"][field]["accession"], ACCESSION)
                    current = read(db, "2026-04-10")
                    self.assertNotIn(field, current["values"])
                    self.assertNotIn(field, current["evidence"])
                    self.assertEqual(current["values"]["equity"], 105_931_000)
                    if field in ("capex", "operating_cash"):
                        self.assertNotIn("free_cash_flow", current["values"])
                    else:
                        self.assertEqual(current["values"]["free_cash_flow"], -6_695_000)
                    db.execute("PRAGMA reverse_unordered_selects=ON")
                    self.assertEqual(read(db, "2026-04-09"), initial)
                    self.assertEqual(read(db, "2026-04-10"), current)

    def test_other_periods_and_editions_do_not_invalidate_annual_payment(self):
        db = connect(":memory:")
        self.addCleanup(db.close)
        load(db, "capex", [
            {}, {"frame": "CY2025"},
            {"frame": "CY2025Q4", "start": "2025-11-01", "form": "10-Q", "val": 40},
            {"frame": "other", "accn": "0001628280-26-024205", "form": "10-Q", "val": 12},
        ])
        self.assertEqual(read(db)["values"]["free_cash_flow"], -6_695_000)

    def test_conflict_reaches_export_and_peer_denominator_without_erasing_saved_run(self):
        from test_annual_comparison_boundaries import AnnualComparisons, AS_OF, CIK

        case = AnnualComparisons()
        case.setUp()
        self.addCleanup(case.doCleanups)
        for i in range(1, 6):
            case.issuer(f"P{i}", i)
        config = case.root / "cash.json"
        config.write_text(json.dumps({"min_peers": 5, "strategies": {
            "quality": {"min_weight_coverage": 1, "weights": {"fcf_margin": 1}}}}))
        args = (case.db, config, AS_OF, case.root / "scores.csv", case.caps)
        run_screens(*args)
        before = case.publish()[0]["screens"]["quality"]
        self.assertEqual(before["components"]["fcf_margin"]["peers"], 6)
        copy = dict(form="10-Q/A", frame="CY2025", start="2025-01-01", end="2025-12-31",
                    filed="2026-02-10", accn=CIK+"-26-000001", val=999)
        payload = {"cik": CIK, "facts": {"us-gaap": {SOURCE["capex"][0]: {"units": {"USD": [copy]}}}}}
        import_companyfacts(case.db, payload, meta(payload))
        row, history, exported = case.publish()
        self.assertEqual(exported["free_cash_flow_usd"], "")
        self.assertEqual(history[1]["values"]["free_cash_flow"], 40)
        self.assertEqual(row["screens"]["quality"]["run_id"], before["run_id"])
        self.assertIsNone(row["screens"]["quality"]["score"])
        self.assertEqual(exported["quality_score"], "")
        latest = run_screens(*args)["runs"][0]
        self.assertEqual(latest["scored"], 5)
        peers = case.db.execute("SELECT components_json FROM screen_results WHERE run_id=? AND score IS NOT NULL",
                                (latest["run_id"],))
        self.assertEqual([json.loads(r[0])["fcf_margin"]["peers"] for r in peers], [5] * 5)
