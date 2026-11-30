"""Synthetic integration acceptance for one annual research run."""
from copy import deepcopy
import unittest

from research.quant_annual_factors import calculate_reviewed_factors, factor_method
from research.quant_research_run import run_annual_research, replay_annual_research
from test_quant_annual_factors import fixture as annual_fixture
from test_quant_reviewed_universe import fixture as roster_fixture
from test_quant_classification_revisions import correction

FACTOR = "operating_margin"
LATE = "2020-06-02T12:00:00+00:00"
REVIEW = "2020-05-30T12:00:00+00:00"


def pin(bundle, history=5, reviewed_at=REVIEW):
    run = calculate_reviewed_factors(bundle, history)
    return {"bundle": bundle, "review": {"run_id": run["run_id"],
                                          "reviewed_at": reviewed_at,
                                          "evidence": "synthetic:derived-review"}}


def fixture(n=7):
    roster, strategy = roster_fixture(n)
    inputs = {}
    for i, row in enumerate(roster["issuers"], 1):
        issuer = row["issuer_id"]
        row["classifications"][0]["classification_id"] = "interval-a"
        row["factors"] = {}
        bundle = annual_fixture(issuer)
        current = bundle["records"][-1]["values"]
        current["operating_income"] = current["revenue"] * i // 10
        inputs[issuer] = pin(bundle)
    strategy["factors"] = {FACTOR: {
        "weight": "1", "direction": "higher", "max_age_days": 540,
        "method": factor_method("synthetic-consolidated-v1", 5)}}
    return roster, inputs, strategy


def execute(*args):
    return run_annual_research(*args, history_years=5)


def results(run):
    return run["reviewed_scoring"]["scoring"]["results"]


class AnnualResearchRunTests(unittest.TestCase):
    def test_exact_lineage_and_replay(self):
        run = execute(*fixture())
        self.assertEqual(run["reviewed_scoring"]["scored_count"], 7)
        self.assertEqual(results(run)["7"]["rank"], 1)
        self.assertEqual(results(run)["1"]["rank"], 7)
        for issuer, row in results(run).items():
            annual = run["annual_runs"][issuer]
            obs = annual["factors"][FACTOR]
            self.assertEqual(obs["input_revisions"], ["r2019"])
            self.assertEqual(row["components"][FACTOR]["revision"], obs["revision"])
            self.assertEqual(row["components"][FACTOR]["peer_count"], 7)
            self.assertEqual(run["provenance"][issuer]["annual_run_id"], annual["run_id"])
            self.assertEqual(run["provenance"][issuer]["review"]["run_id"], annual["run_id"])
        self.assertEqual(replay_annual_research(run), run)

    def test_missing_bundle_and_missing_formula_are_distinct(self):
        roster, inputs, strategy = fixture()
        inputs["1"] = None
        bundle = inputs["2"]["bundle"]
        del bundle["records"][-1]["values"]["operating_income"]
        inputs["2"] = pin(bundle)
        run = execute(roster, inputs, strategy)
        self.assertEqual(run["reviewed_scoring"]["roster_count"], 7)
        self.assertEqual(run["reviewed_scoring"]["scored_count"], 5)
        self.assertEqual(run["provenance"]["1"]["missing"][FACTOR], "no_annual_bundle")
        self.assertEqual(run["provenance"]["2"]["missing"][FACTOR], "missing_required_input")
        self.assertIsNone(results(run)["1"]["score"])
        self.assertIsNone(results(run)["2"]["score"])
        self.assertEqual(results(run)["3"]["components"][FACTOR]["peer_count"], 5)
        self.assertTrue(run["provenance"]["1"]["scoring_missing"])
        self.assertEqual(replay_annual_research(run), run)

    def test_reviewed_revocation_retains_roster_but_excludes_score(self):
        roster, inputs, strategy = fixture()
        roster["issuers"][0]["classifications"].append(correction(status="revoked"))
        run = execute(roster, inputs, strategy)
        self.assertEqual(run["reviewed_scoring"]["roster_count"], 7)
        self.assertEqual(run["reviewed_scoring"]["scored_count"], 6)
        self.assertEqual(run["provenance"]["1"]["classification"]["classification_reason"],
                         "classification_revoked")
        self.assertIsNone(results(run)["1"]["score"])

    def test_exact_roster_and_no_external_factor_injection(self):
        roster, inputs, strategy = fixture()
        del inputs["1"]
        with self.assertRaises(ValueError):
            execute(roster, inputs, strategy)
        roster, inputs, strategy = fixture()
        inputs["unexpected"] = None
        with self.assertRaises(ValueError):
            execute(roster, inputs, strategy)
        roster, inputs, strategy = fixture()
        roster["issuers"][0]["factors"] = {FACTOR: []}
        with self.assertRaises(ValueError):
            execute(roster, inputs, strategy)

    def test_stale_receipt_and_review_cutoffs(self):
        roster, inputs, strategy = fixture()
        inputs["1"]["bundle"]["records"][-1]["values"]["operating_income"] += 1
        with self.assertRaises(ValueError):
            execute(roster, inputs, strategy)
        roster, inputs, strategy = fixture()
        for stamp in ("2019-01-01T00:00:00+00:00", LATE):
            inputs["1"]["review"]["reviewed_at"] = stamp
            with self.subTest(stamp=stamp), self.assertRaises(ValueError):
                execute(roster, inputs, strategy)

    def test_mismatched_issuer_or_cutoff_fails_closed(self):
        roster, inputs, strategy = fixture()
        inputs["1"] = pin(annual_fixture("2"))
        with self.assertRaises(ValueError):
            execute(roster, inputs, strategy)
        roster, inputs, strategy = fixture()
        bundle = inputs["1"]["bundle"]
        bundle["as_of_known"] = "2020-06-01T19:00:00+00:00"
        inputs["1"] = pin(bundle)
        with self.assertRaises(ValueError):
            execute(roster, inputs, strategy)

    def test_late_financial_and_classification_evidence_stays_ineligible(self):
        roster, inputs, strategy = fixture()
        original = execute(roster, inputs, strategy)
        bundle = inputs["1"]["bundle"]
        revised = deepcopy(bundle["records"][-1])
        revised.update(revision="late", public_at="2020-05-20T12:00:00+00:00",
                       known_at="2020-05-21T12:00:00+00:00", reviewed_at=LATE)
        revised["values"]["operating_income"] = 3200
        bundle["records"].append(revised)
        inputs["1"] = pin(bundle)
        roster["issuers"][1]["classifications"].append(
            correction(status="revoked", reviewed_at=LATE))
        before = execute(roster, inputs, strategy)
        self.assertEqual(results(before), results(original))
        self.assertEqual(before["annual_runs"]["1"]["factors"],
                         original["annual_runs"]["1"]["factors"])
        self.assertEqual(replay_annual_research(original), original)

    def test_method_mismatch_and_unsupported_factor(self):
        roster, inputs, strategy = fixture()
        strategy["factors"][FACTOR]["method"] = factor_method("another-basis", 5)
        run = execute(roster, inputs, strategy)
        self.assertEqual(run["reviewed_scoring"]["scored_count"], 0)
        self.assertEqual(run["provenance"]["1"]["scoring_missing"][FACTOR], "method_mismatch")
        strategy["factors"]["price_momentum"] = strategy["factors"].pop(FACTOR)
        with self.assertRaises(ValueError):
            execute(roster, inputs, strategy)

    def test_missing_result_review_cannot_predate_competing_revision(self):
        roster, inputs, strategy = fixture()
        bundle = inputs["1"]["bundle"]
        existing = bundle["records"][-1]
        competing = deepcopy(existing)
        stamp = "2020-06-01T10:00:00+00:00"
        competing.update(revision="competing", reviewed_at=stamp)
        bundle["records"].append(competing)
        inputs["1"] = pin(bundle)
        with self.assertRaisesRegex(ValueError, "derived-run review outside"):
            execute(roster, inputs, strategy)
        inputs["1"] = pin(bundle, reviewed_at=stamp)
        run = execute(roster, inputs, strategy)
        self.assertEqual(run["provenance"]["1"]["missing"][FACTOR],
                         "ambiguous_annual_revision")
        self.assertIsNone(results(run)["1"]["score"])
        self.assertEqual(replay_annual_research(run), run)

    def test_review_floor_ignores_ineligible_revision_and_basis(self):
        roster, inputs, strategy = fixture()
        bundle = inputs["1"]["bundle"]
        for revision, basis, stamp in (
                ("late", bundle["basis"], LATE),
                ("other", "incompatible", "2020-06-01T10:00:00+00:00")):
            row = deepcopy(bundle["records"][-1])
            row.update(revision=revision, basis=basis, reviewed_at=stamp)
            bundle["records"].append(row)
        inputs["1"] = pin(bundle)
        run = execute(roster, inputs, strategy)
        self.assertEqual(run["reviewed_scoring"]["scored_count"], 7)
        self.assertEqual(replay_annual_research(run), run)

    def test_input_order_and_tamper_detection(self):
        roster, inputs, strategy = fixture()
        run = execute(roster, inputs, strategy)
        roster["issuers"].reverse()
        roster["member_ids"].reverse()
        for item in inputs.values():
            item["bundle"]["records"].reverse()
        self.assertEqual(execute(roster, inputs, strategy), run)
        modified = deepcopy(run)
        modified["annual_runs"]["1"]["factors"][FACTOR]["value"] = "9"
        with self.assertRaises(ValueError):
            replay_annual_research(modified)
        modified = deepcopy(run)
        modified["provenance"]["1"]["missing"][FACTOR] = "changed"
        with self.assertRaises(ValueError):
            replay_annual_research(modified)
        modified = deepcopy(run)
        modified["manifest"]["history_years"] = 3
        with self.assertRaises(ValueError):
            replay_annual_research(modified)


if __name__ == "__main__":
    unittest.main()
