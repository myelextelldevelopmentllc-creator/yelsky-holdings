"""Validation-only synthetic integration; do not merge prerequisite diffs.

Exercises the independently authored annual, reviewed-universe v2 and
strategy-comparison modules at their pinned combined candidate.
No actual financial observations, source adapter, or production activation.
"""
from copy import deepcopy
import unittest

from research.quant_annual_factors import (
    calculate_reviewed_factors, factor_method, replay_annual_factors,
)
from research.quant_reviewed_universe import (
    REVISION_METHOD, replay_reviewed_universe, score_reviewed_universe,
)
from research.quant_strategy_comparison import compare_runs, replay_comparison
from test_quant_annual_factors import fixture as annual_fixture
from test_quant_reviewed_universe import fixture as roster_fixture
from test_quant_classification_revisions import correction

LATE = "2020-06-02T12:00:00+00:00"
FACTOR = "operating_margin"


def fixture(n=7):
    roster, left = roster_fixture(n)
    bundles = {}
    for i, row in enumerate(roster["issuers"], 1):
        issuer = row["issuer_id"]
        row["classifications"][0]["classification_id"] = "interval-a"
        row["factors"] = {}
        bundle = annual_fixture(issuer)
        current = bundle["records"][-1]["values"]
        current["operating_income"] = current["revenue"] * i // 10
        bundles[issuer] = bundle
    left["factors"] = {FACTOR: {
        "weight": "1", "direction": "higher", "max_age_days": 540,
        "method": factor_method("synthetic-consolidated-v1", 5)}}
    right = deepcopy(left)
    right.update(version="synthetic-short-v1", side="short")
    right["factors"][FACTOR]["direction"] = "lower"
    return roster, bundles, left, right


def assemble(roster, bundles, left, right):
    """Test-local bridge, not an authoritative adapter or human attestation."""
    roster = deepcopy(roster)
    annual = {}
    if set(bundles) != set(roster["member_ids"]):
        raise ValueError("test bundles must exactly match roster")
    for row in roster["issuers"]:
        issuer = row["issuer_id"]
        bundle = bundles[issuer]
        if bundle["issuer_id"] != issuer or any(
                bundle[key] != roster[key] for key in
                ("as_of", "as_of_public", "as_of_known")):
            raise ValueError("issuer or cutoff mismatch")
        run = calculate_reviewed_factors(bundle)
        annual[issuer] = run
        row["factors"] = {}
        for name, obs in run["factors"].items():
            # Synthetic acceptance only: the latest contributing review is
            # used as the derived review bound, not a real reviewer identity.
            row["factors"][name] = [dict(obs, reviewed=True,
                                          reviewed_at=obs["known_at"])]
    a = score_reviewed_universe(roster, left, method=REVISION_METHOD)
    b = score_reviewed_universe(roster, right, method=REVISION_METHOD)
    compare = compare_runs(a["scoring"], b["scoring"], {"long": 2, "short": 2})
    return annual, a, b, compare


class CombinedQuantAcceptanceTests(unittest.TestCase):
    def test_all_layers_exact_replay_and_input_lineage(self):
        annual, a, b, comparison = assemble(*fixture())
        self.assertEqual(a["scored_count"], 7)
        self.assertEqual(b["scored_count"], 7)
        self.assertEqual(comparison["research_shortlists"]["long"], ["7", "6"])
        self.assertEqual(comparison["research_shortlists"]["short"], ["1", "2"])
        for issuer, run in annual.items():
            obs = run["factors"][FACTOR]
            self.assertEqual(obs["input_revisions"], ["r2019"])
            for score_run in (a, b):
                component = score_run["scoring"]["results"][issuer]["components"][FACTOR]
                self.assertEqual(component["revision"], obs["revision"])
                self.assertEqual(component["peer_count"], 7)
            self.assertEqual(replay_annual_factors(run), run)
        self.assertEqual(replay_reviewed_universe(a), a)
        self.assertEqual(replay_reviewed_universe(b), b)
        self.assertEqual(replay_comparison(comparison), comparison)

    def test_missing_formula_and_closed_classification_remain_visible(self):
        roster, bundles, left, right = fixture()
        del bundles["1"]["records"][-1]["values"]["operating_income"]
        roster["issuers"][1]["classifications"].append(
            correction(valid_to="2020-06-01"))
        annual, a, b, comparison = assemble(roster, bundles, left, right)
        self.assertEqual(annual["1"]["missing"][FACTOR], "missing_required_input")
        self.assertEqual(a["evidence_audit"]["2"]["classification_reason"],
                         "no_eligible_classification")
        self.assertEqual(a["roster_count"], 7)
        self.assertEqual(a["scored_count"], 5)
        self.assertEqual(b["scored_count"], 5)
        self.assertEqual(a["scoring"]["results"]["3"]["components"][FACTOR]["peer_count"], 5)
        self.assertEqual(comparison["comparison"]["neither_scored"], 2)
        self.assertEqual(comparison["comparison"]["rows"]["1"]["coverage"], "neither")
        self.assertEqual(comparison["comparison"]["rows"]["2"]["coverage"], "neither")

    def test_late_financial_and_classification_reviews_do_not_change_past_scores(self):
        roster, bundles, left, right = fixture()
        baseline = assemble(roster, bundles, left, right)
        revised = deepcopy(bundles["1"]["records"][-1])
        revised.update(revision="late-revision", public_at="2020-05-20T12:00:00+00:00",
                       known_at="2020-05-21T12:00:00+00:00", reviewed_at=LATE)
        revised["values"]["operating_income"] = 3200
        bundles["1"]["records"].append(revised)
        roster["issuers"][1]["classifications"].append(
            correction(valid_to="2020-06-01", reviewed_at=LATE))
        before = assemble(roster, bundles, left, right)
        self.assertEqual(before[0]["1"]["factors"], baseline[0]["1"]["factors"])
        self.assertEqual(before[1]["scoring"]["results"], baseline[1]["scoring"]["results"])
        self.assertEqual(before[3]["research_shortlists"], baseline[3]["research_shortlists"])
        roster.update(as_of="2020-06-03", as_of_known="2020-06-03T12:00:00+00:00")
        for bundle in bundles.values():
            bundle.update(as_of=roster["as_of"], as_of_known=roster["as_of_known"])
        after = assemble(roster, bundles, left, right)
        self.assertEqual(after[0]["1"]["factors"][FACTOR]["input_revisions"], ["late-revision"])
        self.assertEqual(after[1]["scored_count"], 6)
        self.assertEqual(after[3]["research_shortlists"]["long"][0], "1")
        self.assertEqual(replay_comparison(before[3]), before[3])

    def test_cutoff_and_issuer_mismatch_fail_closed(self):
        roster, bundles, left, right = fixture()
        bundles["1"]["issuer_id"] = "2"
        with self.assertRaises(ValueError):
            assemble(roster, bundles, left, right)
        bundles["1"]["issuer_id"] = "1"
        bundles["1"]["as_of_known"] = "2020-06-01T19:00:00+00:00"
        with self.assertRaises(ValueError):
            assemble(roster, bundles, left, right)

    def test_method_mismatch_not_silently_substituted(self):
        roster, bundles, left, right = fixture()
        left["factors"][FACTOR]["method"] = factor_method("other-basis", 5)
        _, a, b, comparison = assemble(roster, bundles, left, right)
        self.assertEqual(a["scored_count"], 0)
        self.assertEqual(b["scored_count"], 7)
        self.assertEqual(a["scoring"]["results"]["1"]["missing"][FACTOR], "method_mismatch")
        self.assertEqual(comparison["comparison"]["right_only"], 7)

    def test_tampering_at_any_layer_is_rejected(self):
        annual, a, _, comparison = assemble(*fixture())
        annual["1"]["factors"][FACTOR]["value"] = "9"
        with self.assertRaises(ValueError):
            replay_annual_factors(annual["1"])
        a["evidence_audit"]["1"]["classification_id"] = "modified"
        with self.assertRaises(ValueError):
            replay_reviewed_universe(a)
        comparison["research_shortlists"]["long"] = ["1"]
        with self.assertRaises(ValueError):
            replay_comparison(comparison)


if __name__ == "__main__":
    unittest.main()
