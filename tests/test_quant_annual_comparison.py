"""Permanent cross-layer acceptance on the actual reviewed research pipeline."""
from copy import deepcopy
import unittest

from research.quant_annual_factors import factor_method
from research.quant_research_run import run_annual_research
from research.quant_annual_comparison import (
    compare_annual_research_runs, decision_results, replay_annual_comparison,
    run_annual_comparison,
)
from test_quant_research_run import fixture as annual_fixture, pin, FACTOR, LATE
from test_quant_classification_revisions import correction

LIMITS = {"long": 2, "short": 2}


def fixture():
    roster, inputs, left = annual_fixture()
    right = deepcopy(left)
    right.update(version="synthetic-short-v1", side="short")
    right["factors"][FACTOR]["direction"] = "lower"
    return roster, inputs, left, right


def execute(*args, limits=LIMITS):
    return run_annual_comparison(*args, history_years=5, shortlist_limits=limits)


class AnnualComparisonTests(unittest.TestCase):
    def test_full_lineage_and_exact_replay(self):
        run = execute(*fixture())
        self.assertEqual(run["comparison"]["both_scored"], 7)
        self.assertEqual(run["research_shortlists"]["long"], ["7", "6"])
        self.assertEqual(run["research_shortlists"]["short"], ["1", "2"])
        left, right = run["manifest"]["left"], run["manifest"]["right"]
        self.assertEqual(run["left_run_id"], left["run_id"])
        self.assertEqual(run["right_run_id"], right["run_id"])
        self.assertEqual(left["annual_runs"], right["annual_runs"])
        for issuer, annual in left["annual_runs"].items():
            obs = annual["factors"][FACTOR]
            self.assertEqual(obs["input_revisions"], ["r2019"])
            for side in (left, right):
                score = side["reviewed_scoring"]["scoring"]["results"][issuer]
                self.assertEqual(score["components"][FACTOR]["revision"], obs["revision"])
                self.assertEqual(side["provenance"][issuer]["review"]["run_id"], annual["run_id"])
        self.assertEqual(replay_annual_comparison(run), run)

    def test_missing_financial_data_and_revocation_preserve_denominator(self):
        roster, inputs, left, right = fixture()
        inputs["1"] = None
        roster["issuers"][1]["classifications"].append(correction(status="revoked"))
        run = execute(roster, inputs, left, right)
        self.assertEqual(run["comparison"]["issuer_count"], 7)
        self.assertEqual(run["comparison"]["both_scored"], 5)
        self.assertEqual(run["comparison"]["neither_scored"], 2)
        for issuer in ("1", "2"):
            self.assertEqual(run["comparison"]["rows"][issuer]["coverage"], "neither")
        audit = run["manifest"]["left"]["provenance"]
        self.assertEqual(audit["1"]["missing"][FACTOR], "no_annual_bundle")
        self.assertEqual(audit["2"]["classification"]["classification_reason"],
                         "classification_revoked")
        self.assertEqual(replay_annual_comparison(run), run)

    def test_late_review_does_not_leak_through_decision_view_or_identifier(self):
        roster, inputs, left, right = fixture()
        baseline = execute(roster, inputs, left, right)
        bundle = inputs["1"]["bundle"]
        revised = deepcopy(bundle["records"][-1])
        revised.update(revision="late-revision", public_at="2020-05-20T12:00:00+00:00",
                       known_at="2020-05-21T12:00:00+00:00", reviewed_at=LATE)
        revised["values"]["operating_income"] = 3200
        bundle["records"].append(revised)
        inputs["1"] = pin(bundle)
        roster["issuers"][1]["classifications"].append(
            correction(status="revoked", reviewed_at=LATE))
        before = execute(roster, inputs, left, right)
        self.assertNotEqual(before["run_id"], baseline["run_id"])
        self.assertEqual(decision_results(before), decision_results(baseline))
        roster.update(as_of="2020-06-03", as_of_known="2020-06-03T12:00:00+00:00")
        for issuer, item in inputs.items():
            item["bundle"].update(as_of=roster["as_of"], as_of_known=roster["as_of_known"])
            inputs[issuer] = pin(item["bundle"], reviewed_at=roster["as_of_known"])
        after = execute(roster, inputs, left, right)
        self.assertEqual(after["comparison"]["both_scored"], 6)
        self.assertEqual(after["research_shortlists"]["long"][0], "1")
        self.assertEqual(replay_annual_comparison(before), before)

    def test_full_evidence_equality_even_when_projected_scores_match(self):
        roster, inputs, left, right = fixture()
        a = run_annual_research(roster, inputs, left, history_years=5)
        altered = deepcopy(inputs)
        bundle = altered["1"]["bundle"]
        record = deepcopy(bundle["records"][-1])
        record.update(revision="not-yet-reviewed", reviewed_at=LATE)
        bundle["records"].append(record)
        altered["1"] = pin(bundle)
        b = run_annual_research(roster, altered, right, history_years=5)
        self.assertEqual(a["reviewed_scoring"]["scoring"]["manifest"]["snapshot"],
                         b["reviewed_scoring"]["scoring"]["manifest"]["snapshot"])
        with self.assertRaisesRegex(ValueError, "identical annual_inputs"):
            compare_annual_research_runs(a, b)
        changed_roster = deepcopy(roster)
        changed_roster["issuers"][0]["classifications"].append(
            correction(status="revoked", reviewed_at=LATE))
        b = run_annual_research(changed_roster, inputs, right, history_years=5)
        with self.assertRaisesRegex(ValueError, "identical roster"):
            compare_annual_research_runs(a, b)

    def test_receipt_mismatch_and_inconsistent_method(self):
        roster, inputs, left, right = fixture()
        a = run_annual_research(roster, inputs, left, history_years=5)
        altered = deepcopy(inputs)
        altered["1"]["review"]["evidence"] = "synthetic:another-review"
        b = run_annual_research(roster, altered, right, history_years=5)
        with self.assertRaisesRegex(ValueError, "identical annual_inputs"):
            compare_annual_research_runs(a, b)
        left["factors"][FACTOR]["method"] = factor_method("other-basis", 5)
        run = execute(roster, inputs, left, right)
        self.assertEqual(run["comparison"]["right_only"], 7)
        self.assertEqual(run["comparison"]["rows"]["1"]["left_missing"][FACTOR],
                         "method_mismatch")
        self.assertEqual(run["research_shortlists"]["long"], [])

    def test_ties_and_conflicts_abstain_without_backfill(self):
        roster, inputs, left, right = fixture()
        bundle = inputs["6"]["bundle"]
        bundle["records"][-1]["values"]["operating_income"] = (
            inputs["7"]["bundle"]["records"][-1]["values"]["operating_income"])
        inputs["6"] = pin(bundle)
        run = execute(roster, inputs, left, right, limits={"long": 1, "short": 1})
        self.assertEqual(run["research_shortlists"]["long_boundary_ties"], ["6", "7"])
        self.assertEqual(run["research_shortlists"]["long"], [])
        right["factors"][FACTOR]["direction"] = "higher"
        run = execute(roster, inputs, left, right)
        self.assertEqual(run["research_shortlists"]["conflicts"], ["6", "7"])
        self.assertEqual(run["research_shortlists"]["long"], [])
        self.assertEqual(run["research_shortlists"]["short"], [])

    def test_tamper_rejection_and_decision_view_allowlist(self):
        run = execute(*fixture())
        view = decision_results(run)
        self.assertEqual(set(view), {"method", "decision_id", "as_of", "as_of_public",
                                     "as_of_known", "left_strategy_version",
                                     "right_strategy_version", "left_strategy_config_id",
                                     "right_strategy_config_id", "history_years",
                                     "shortlist_limits", "comparison",
                                     "research_shortlists"})
        for mutate in (
            lambda r: r["manifest"]["left"]["annual_runs"]["1"]["factors"][FACTOR].update(value="99"),
            lambda r: r["manifest"]["right"]["provenance"]["1"].update(missing={FACTOR: "forged"}),
            lambda r: r["research_shortlists"].update(long=["1"]),
            lambda r: r.update(comparison_run_id="forged"),
        ):
            changed = deepcopy(run)
            mutate(changed)
            # Force a fresh outer hash for manifest changes: nested replay
            # must still reject the altered annual run or provenance.
            from research.quant_reliability import _hash
            changed["run_id"] = _hash(changed["manifest"])
            with self.assertRaises(ValueError):
                decision_results(changed)

    def test_decision_id_pins_configuration_even_when_scores_match(self):
        roster, inputs, left, right = fixture()
        before = decision_results(execute(roster, inputs, left, right))
        left["factors"][FACTOR]["max_age_days"] = 541
        after = decision_results(execute(roster, inputs, left, right))
        self.assertEqual(before["comparison"], after["comparison"])
        self.assertEqual(before["research_shortlists"], after["research_shortlists"])
        self.assertNotEqual(before["left_strategy_config_id"], after["left_strategy_config_id"])
        self.assertNotEqual(before["decision_id"], after["decision_id"])
        left["audit_note"] = "arbitrary future metadata"
        self.assertEqual(after, decision_results(execute(roster, inputs, left, right)))

    def test_permutation_and_invalid_cutoffs(self):
        roster, inputs, left, right = fixture()
        run = execute(roster, inputs, left, right)
        roster["issuers"].reverse()
        roster["member_ids"].reverse()
        for item in inputs.values():
            item["bundle"]["records"].reverse()
        self.assertEqual(execute(roster, inputs, left, right), run)
        bundle = inputs["1"]["bundle"]
        bundle["as_of_known"] = "2020-06-01T19:00:00+00:00"
        inputs["1"] = pin(bundle)
        with self.assertRaises(ValueError):
            execute(roster, inputs, left, right)


if __name__ == "__main__":
    unittest.main()
