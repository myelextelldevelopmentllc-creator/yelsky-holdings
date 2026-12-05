"""Stage 2 independent arithmetic oracles; synthetic only, not market coverage."""
from copy import deepcopy
from fractions import Fraction as F
from hashlib import sha256
import json
import random
import unittest

from research.quant_reliability import score_snapshot, replay
from research.quant_annual_factors import calculate_reviewed_factors, factor_method
from research.quant_annual_comparison import (
    decision_results, replay_annual_comparison, run_annual_comparison,
)
from research.quant_portfolio_plan import allocation_config_id, decision_target, plan_targets, replay_targets
from research.quant_strategy_comparison import compare_strategies, replay_comparison
from research.quant_reviewed_universe import (
    METHOD, REVISION_METHOD, score_reviewed_universe, replay_reviewed_universe,
)

EARLY = "2020-05-01T12:00:00Z"
PUBLIC = "2020-06-01T19:00:00Z"
KNOWN = "2020-06-01T20:00:00Z"


def evidence(**changes):
    return dict(public_at=EARLY, known_at=EARLY, reviewed_at=EARLY,
                reviewed=True, evidence="synthetic only") | changes


def obs(value, revision="original", **changes):
    return evidence(value=value, revision=revision, method="factor-v1",
                    period_end="2019-12-31") | changes


def fixture(values):
    rows = []
    for i, value in enumerate(values):
        row = {"issuer_id": str(i), "membership": evidence(
            revision="member", valid_from="2010-01-01", valid_to=None),
            "classifications": [evidence(revision="class", classification_id="c1",
                scheme="synthetic", valid_from="2010-01-01", valid_to=None,
                category="operating", sector="A", country="US")],
            "factors": {"quality": [obs(value)]}}
        rows.append(row)
    snapshot = evidence(as_of="2020-06-01", as_of_public=PUBLIC, as_of_known=KNOWN,
        universe_version="oracle-roster", complete_reviewed=True,
        classification_scheme="synthetic", member_ids=[r["issuer_id"] for r in rows],
        issuers=rows)
    strategy = dict(version="oracle-strategy-v1", side="long", min_peers=5,
        min_coverage="1", scopes=["sector_country"], winsorize_1_99=False,
        factors={"quality": dict(weight="1", direction="higher", max_age_days=540,
                                 method="factor-v1")})
    return snapshot, strategy


def run(snapshot, strategy):
    return score_reviewed_universe(snapshot, strategy, method=REVISION_METHOD)


def scores(result):
    return result["scoring"]["results"]


def oracle_percentile(value, population):
    # Pairwise counting, independent of the engine's sort/bisect algorithm.
    return F(100 * sum(x < value for x in population) +
             50 * sum(x == value for x in population), len(population))


def oracle_hash(value):
    return sha256(json.dumps(value, sort_keys=True, separators=(",", ":"),
                            allow_nan=False).encode()).hexdigest()


class Stage2OracleTests(unittest.TestCase):
    def test_seeded_midrank_and_competition_rank_oracle(self):
        rng = random.Random(2917)
        for n in (5, 8, 19, 101):
            values = [rng.randint(-8, 8) for _ in range(n)]
            snapshot, strategy = fixture(values)
            for direction in ("higher", "lower"):
                strategy["factors"]["quality"]["direction"] = direction
                expected = [oracle_percentile(v, values) for v in values]
                if direction == "lower":
                    expected = [100 - p for p in expected]
                result = run(snapshot, strategy)
                for i, p in enumerate(expected):
                    row = scores(result)[str(i)]
                    self.assertEqual(F(row["score"]), p)
                    self.assertEqual(row["rank"], 1 + sum(q > p for q in expected))
                    self.assertEqual(row["components"]["quality"]["peer_count"], n)
                self.assertEqual(replay_reviewed_universe(result), result)

    def test_linear_winsorization_oracle(self):
        values = list(range(105))
        snapshot, strategy = fixture(values)
        raw = scores(run(snapshot, strategy))
        strategy["winsorize_1_99"] = True
        result = run(snapshot, strategy)
        # For values 0..104, linear order-statistic interpolation is exact.
        lo, hi = F(104, 100), F(104 * 99, 100)
        clipped = [max(lo, min(hi, F(v))) for v in values]
        for i, v in enumerate(clipped):
            component = scores(result)[str(i)]["components"]["quality"]
            self.assertEqual([F(x) for x in component["clip_bounds"]], [lo, hi])
            self.assertEqual(F(component["percentile"]), oracle_percentile(v, clipped))
        self.assertEqual(scores(result)["0"]["score"], scores(result)["1"]["score"])
        self.assertNotEqual(raw["0"]["score"], scores(result)["0"]["score"])

    def test_factor_specific_population_and_coverage_oracle(self):
        snapshot, strategy = fixture(list(range(8)))
        strategy.update(scopes=["sector_country", "sector"], min_coverage="0.6")
        strategy["factors"]["quality"]["weight"] = "0.6"
        strategy["factors"]["leverage"] = dict(weight="0.4", direction="lower",
            max_age_days=540, method="factor-v1")
        for i, row in enumerate(snapshot["issuers"]):
            if i >= 5:
                row["classifications"][0]["country"] = "CA"
            row["factors"]["leverage"] = [] if i == 0 else [obs(i)]
        result = scores(run(snapshot, strategy))
        for i in range(8):
            q_population = list(range(5)) if i < 5 else list(range(8))
            q = oracle_percentile(i, q_population)
            row = result[str(i)]
            self.assertEqual(row["components"]["quality"]["peer_count"], len(q_population))
            if i == 0:
                self.assertEqual(F(row["score"]), q)
                self.assertEqual(F(row["covered_weight"]), F(3, 5))
                self.assertNotIn("leverage", row["components"])
            else:
                lev = 100 - oracle_percentile(i, list(range(1, 8)))
                self.assertEqual(row["components"]["leverage"]["peer_count"], 7)
                self.assertEqual(F(row["score"]), F(3, 5)*q + F(2, 5)*lev)
        strategy["min_coverage"] = "0.6001"
        self.assertIsNone(scores(run(snapshot, strategy))["0"]["score"])

    def test_zero_missing_and_insufficient_peers(self):
        snapshot, strategy = fixture([0, 1, 2, 3, 4, None])
        result = run(snapshot, strategy)
        self.assertEqual(result["roster_count"], 6)
        self.assertEqual(F(scores(result)["0"]["score"]), 10)
        self.assertEqual(scores(result)["5"]["missing"]["quality"], "missing_value")
        snapshot["issuers"][4]["factors"]["quality"] = []
        result = run(snapshot, strategy)
        self.assertEqual(result["roster_count"], 6)
        self.assertEqual(result["scored_count"], 0)
        self.assertEqual(scores(result)["0"]["missing"]["quality"],
                         "insufficient_valid_peers")

    def test_independent_public_knowledge_review_boundaries(self):
        snapshot, strategy = fixture(list(range(6)))
        base = run(snapshot, strategy)
        row = snapshot["issuers"][0]["factors"]["quality"]
        row.append(obs(99, "amended", public_at="2020-06-01T19:10:00Z",
                       known_at="2020-06-01T19:30:00Z", reviewed_at="2020-06-01T19:45:00Z"))
        for public, known, reason in (
            (PUBLIC, KNOWN, "not_public_at_cutoff"),
            (KNOWN, "2020-06-01T19:29:59Z", "not_known_at_cutoff"),
            (KNOWN, "2020-06-01T19:44:59Z", "not_reviewed_at_cutoff"),
        ):
            snapshot.update(as_of_public=public, as_of_known=known)
            result = run(snapshot, strategy)
            self.assertEqual(scores(result), scores(base))
            self.assertEqual(result["evidence_audit"]["0"]["factor_rejections"]["quality"],
                             {reason: 1})
        snapshot.update(as_of_public=KNOWN, as_of_known="2020-06-01T19:45:00Z")
        result = run(snapshot, strategy)
        self.assertEqual(scores(result)["0"]["components"]["quality"]["revision"], "amended")
        self.assertEqual(F(scores(result)["0"]["score"]), F(275, 3))
        self.assertEqual(replay_reviewed_universe(base), base)

    def test_method_change_and_ambiguous_revision_abstention(self):
        snapshot, strategy = fixture(list(range(7)))
        original = run(snapshot, strategy)
        row = snapshot["issuers"][0]["factors"]["quality"]
        row.append(obs(99, "new-method", method="factor-v2"))
        self.assertEqual(scores(run(snapshot, strategy)), scores(original))
        strategy["factors"]["quality"]["method"] = "factor-v2"
        self.assertEqual(run(snapshot, strategy)["scored_count"], 0)
        strategy["factors"]["quality"]["method"] = "factor-v1"
        row.append(obs(22, "conflicting"))
        result = run(snapshot, strategy)
        self.assertEqual(scores(result)["0"]["missing"]["quality"], "ambiguous_revision")
        self.assertEqual(scores(result)["1"]["components"]["quality"]["peer_count"], 6)

    def test_versioned_classification_boundary_preserves_legacy_replay(self):
        snapshot, strategy = fixture(list(range(6)))
        old = score_reviewed_universe(snapshot, strategy, method=METHOD)
        row = snapshot["issuers"][0]["classifications"]
        row.append(dict(row[0], revision="amended", valid_to="2020-06-01",
            public_at="2020-05-20T12:00:00Z", known_at="2020-05-20T12:00:00Z",
            reviewed_at="2020-05-20T12:00:00Z"))
        legacy = score_reviewed_universe(snapshot, strategy, method=METHOD)
        revised = run(snapshot, strategy)
        self.assertEqual(scores(legacy), scores(old))
        self.assertEqual(revised["roster_count"], 6)
        self.assertIsNone(scores(revised)["0"]["score"])
        self.assertEqual(scores(revised)["1"]["components"]["quality"]["peer_count"], 5)
        self.assertEqual(replay_reviewed_universe(old), old)
        self.assertEqual(replay_reviewed_universe(legacy), legacy)
        self.assertEqual(replay_reviewed_universe(revised), revised)

    def test_roster_and_chronology_fail_closed(self):
        for mutate in (
            lambda s: s["member_ids"].pop(),
            lambda s: s["issuers"][0]["membership"].update(valid_to="2020-06-01"),
            lambda s: s["issuers"][0]["factors"]["quality"][0].update(
                known_at="2020-04-30T12:00:00Z"),
            lambda s: s["issuers"][0]["classifications"][0].update(
                reviewed_at="2020-04-30T12:00:00Z"),
        ):
            snapshot, strategy = fixture(list(range(6)))
            mutate(snapshot)
            with self.assertRaises(ValueError):
                run(snapshot, strategy)

    def test_permutations_and_rehashed_output_tampering(self):
        snapshot, strategy = fixture(list(range(6)))
        result = run(snapshot, strategy)
        snapshot["member_ids"].reverse()
        snapshot["issuers"].reverse()
        self.assertEqual(run(snapshot, strategy), result)
        changed = deepcopy(result)
        changed["scoring"]["results"]["0"]["score"] = "100"
        changed["scoring"]["run_id"] = oracle_hash(changed["scoring"]["manifest"])
        changed["run_id"] = oracle_hash(changed["manifest"])
        with self.assertRaises(ValueError):
            replay_reviewed_universe(changed)
        inner = result["scoring"]
        self.assertEqual(replay(inner), inner)
        self.assertEqual(score_snapshot(inner["manifest"]["snapshot"],
                                        inner["manifest"]["strategy"]), inner)


# Synthetic dates and amounts are fixture assertions, never exchange or issuer data.
BASIS = "oracle-consolidated-v1"
FACTOR = "operating_margin"
LIMITS = {"long": 3, "short": 2}
BUDGETS = {"long_budget": "0.35", "short_budget": "0.45"}
DECISION = "2020-06-01T20:00:00Z"
EXECUTION = "2020-06-02T13:30:00Z"


def annual_fixture():
    roster, left = fixture(list(range(8)))
    inputs = {}
    for i, row in enumerate(roster["issuers"]):
        row["factors"] = {}
        # Six contiguous fiscal years, independent exact 10%..80% margins.
        records = []
        for year in range(2014, 2020):
            stamp = f"{year+1}-02-01T12:00:00Z"
            records.append(dict(fiscal_year=year, period_start=f"{year}-01-01",
                period_end=f"{year}-12-31", public_at=stamp, known_at=stamp,
                reviewed_at=stamp, reviewed=True, revision=f"r{year}",
                basis=BASIS, currency="USD", evidence="synthetic annual",
                values={"revenue": 1000, "operating_income": 100*(i+1)}))
        bundle = dict(issuer_id=row["issuer_id"], category="operating",
            as_of=roster["as_of"], as_of_public=roster["as_of_public"],
            as_of_known=roster["as_of_known"], basis=BASIS, currency="USD",
            complete_reviewed=True, reviewed_at=EARLY, evidence="synthetic bundle",
            records=records)
        inputs[row["issuer_id"]] = pin_annual(bundle, KNOWN)
    left["factors"] = {FACTOR: dict(weight="1", direction="higher",
        max_age_days=540, method=factor_method(BASIS, 5))}
    right = deepcopy(left)
    right.update(version="oracle-short-v1", side="short")
    right["factors"][FACTOR]["direction"] = "lower"
    return roster, inputs, left, right


def pin_annual(bundle, reviewed_at):
    return {"bundle": bundle, "review": {
        "run_id": calculate_reviewed_factors(bundle, 5)["run_id"],
        "reviewed_at": reviewed_at, "evidence": "synthetic derived review"}}


def annual_compare(args):
    return run_annual_comparison(*args, history_years=5, shortlist_limits=LIMITS)


def target_plan(comparison):
    calendar = dict(calendar_id="synthetic-utc", evidence="synthetic calendar",
        complete_reviewed=True, start="2020-06-01", end="2020-06-02",
        public_at=EARLY, known_at=EARLY, reviewed_at=EARLY,
        days=[dict(date=f"2020-06-0{d}", status="open",
                   open=f"2020-06-0{d}T13:30:00Z", close=f"2020-06-0{d}T20:00:00Z",
                   evidence="synthetic session") for d in (1, 2)])
    approval = dict(config_id=allocation_config_id(comparison, **BUDGETS),
        known_at=EARLY, reviewed_at=EARLY, evidence="synthetic policy review")
    return plan_targets(calendar, approval, [dict(comparison_run=comparison,
        decision_at=DECISION, execution_at=EXECUTION)], **BUDGETS)


def target_view(plan):
    return decision_target(plan, decision_id=plan["targets"][0]["decision_id"])


class ReviewedConsumerBoundaryTests(unittest.TestCase):
    def test_legacy_comparison_is_not_a_review_receipt(self):
        snapshot, left = fixture(list(range(8)))
        right = deepcopy(left)
        right.update(version="raw-short-v1", side="short")
        right["factors"]["quality"]["direction"] = "lower"
        raw = deepcopy(run(snapshot, left)["scoring"]["manifest"]["snapshot"])
        # Characterization only: do not alter saved legacy replay semantics.
        # The bare comparison ignores a supplied roster list and accepts an
        # impossible chronology. It must not be treated as reviewed evidence.
        raw["member_ids"] = snapshot["member_ids"][:]
        raw["issuers"].pop()
        raw["issuers"][0]["factors"]["quality"][0].update(
            value=99, public_at="2020-05-20T12:00:00Z", known_at=EARLY)
        legacy = compare_strategies(raw, left, right, LIMITS)
        self.assertEqual(legacy["comparison"]["issuer_count"], 7)
        self.assertEqual(F(legacy["comparison"]["rows"]["0"]["left_score"]), F(650, 7))
        self.assertEqual(replay_comparison(legacy), legacy)
        # Neither a valid legacy hash nor exact arithmetic establishes review.
        with self.assertRaises(ValueError):
            decision_results(legacy)
        with self.assertRaises(ValueError):
            allocation_config_id(legacy, **BUDGETS)
        missing = deepcopy(snapshot)
        missing["issuers"].pop()
        with self.assertRaisesRegex(ValueError, "exactly match reviewed roster"):
            run(missing, left)
        snapshot["issuers"][0]["factors"]["quality"][0].update(
            value=99, public_at="2020-05-20T12:00:00Z", known_at=EARLY)
        with self.assertRaisesRegex(ValueError, "knowledge precedes public"):
            run(snapshot, left)

    def test_full_research_to_target_independent_exact_oracle(self):
        args = annual_fixture()
        comparison = annual_compare(args)
        view = decision_results(comparison)
        self.assertEqual(view["comparison"]["issuer_count"], 8)
        for i in range(8):
            row = view["comparison"]["rows"][str(i)]
            self.assertEqual(F(row["left_score"]), F(100*i+50, 8))
            self.assertEqual(F(row["right_score"]), 100-F(100*i+50, 8))
            self.assertEqual((row["left_rank"], row["right_rank"]), (8-i, i+1))
        plan = target_plan(comparison)
        target = target_view(plan)
        self.assertEqual(target["issuer_target_weights"], {
            "7": "7/60", "6": "7/60", "5": "7/60", "0": "-9/40", "1": "-9/40"})
        self.assertEqual((target["gross_target"], target["net_target"]), ("4/5", "-1/10"))
        self.assertEqual(target["execution_at"], EXECUTION)
        self.assertEqual(replay_annual_comparison(comparison), comparison)
        self.assertEqual(replay_targets(plan), plan)
        self.assertEqual(target["target_id"], oracle_hash({k: v for k,v in target.items()
                         if k != "target_id"}))
        # Keep the exact decision-time projection invariant to unordered inputs.
        args[0]["issuers"].reverse()
        args[0]["member_ids"].reverse()
        for item in args[1].values():
            item["bundle"]["records"].reverse()
        self.assertEqual(target_plan(annual_compare(args)), plan)

    def test_joint_late_classification_and_missing_factor_corrections(self):
        args = annual_fixture()
        baseline = annual_compare(args)
        before = target_plan(baseline)
        roster, inputs, _, _ = args
        times = dict(public_at="2020-06-01T19:10:00Z", known_at="2020-06-01T19:30:00Z",
                     reviewed_at="2020-06-01T19:45:00Z")
        cls = roster["issuers"][7]["classifications"]
        cls.append(dict(cls[0], revision="late-country", country="CA", **times))
        bundle = inputs["6"]["bundle"]
        latest = deepcopy(bundle["records"][-1])
        latest.update(revision="late-missing", **times)
        latest["values"]["operating_income"] = None
        bundle["records"].append(latest)
        inputs["6"] = pin_annual(bundle, KNOWN)
        amended = annual_compare(args)
        self.assertNotEqual(amended["run_id"], baseline["run_id"])
        self.assertEqual(decision_results(amended), decision_results(baseline))
        self.assertEqual(target_view(target_plan(amended)), target_view(before))
        # Both become available only at the independent public AND local review cutoffs.
        for public, known in ((KNOWN, "2020-06-01T19:29:59Z"),
                              (KNOWN, "2020-06-01T19:44:59Z"), (KNOWN, KNOWN)):
            roster.update(as_of_public=public, as_of_known=known)
            for issuer, item in inputs.items():
                item["bundle"].update(as_of_public=public, as_of_known=known)
                inputs[issuer] = pin_annual(item["bundle"], known)
            view = decision_results(annual_compare(args))
            self.assertEqual(view["comparison"]["issuer_count"], 8)
            self.assertEqual(view["comparison"]["both_scored"], 6 if known == KNOWN else 8)
        updated = annual_compare(args)
        rows = updated["comparison"]["rows"]
        self.assertEqual(rows["7"]["left_missing"][FACTOR], "insufficient_valid_peers")
        self.assertIsNone(rows["6"]["left_score"])
        provenance = updated["manifest"]["left"]["provenance"]
        self.assertEqual(provenance["6"]["missing"][FACTOR], "missing_required_input")
        self.assertEqual(provenance["7"]["classification"]["classification_revision"], "late-country")
        target = target_view(target_plan(updated))
        self.assertEqual(set(target["issuer_target_weights"]), {"5", "4", "3", "0", "1"})
        self.assertNotEqual(target["target_id"], target_view(before)["target_id"])
        self.assertEqual(replay_targets(before), before)

    def test_missing_annual_key_vs_explicit_missing_bundle_and_roster_gap(self):
        args = annual_fixture()
        args[1].pop("0")
        with self.assertRaisesRegex(ValueError, "explicitly cover entire roster"):
            annual_compare(args)
        args[1]["0"] = None
        result = annual_compare(args)
        self.assertEqual(result["comparison"]["issuer_count"], 8)
        self.assertEqual(result["comparison"]["both_scored"], 7)
        self.assertEqual(result["comparison"]["rows"]["0"]["coverage"], "neither")
        self.assertEqual(result["manifest"]["left"]["provenance"]["0"]["missing"][FACTOR],
                         "no_annual_bundle")
        self.assertNotIn("0", target_view(target_plan(result))["issuer_target_weights"])
        args[0]["issuers"].pop()
        with self.assertRaisesRegex(ValueError, "exactly match roster"):
            annual_compare(args)

    def test_nested_rehashed_output_cannot_launder_legacy_or_altered_annual_run(self):
        comparison = annual_compare(annual_fixture())
        changed = deepcopy(comparison)
        inner = changed["manifest"]["left"]
        inner["reviewed_scoring"]["scoring"]["results"]["0"]["score"] = "99"
        # The outer digest can be recomputed by a caller; replay still must reject.
        changed["run_id"] = oracle_hash(changed["manifest"])
        with self.assertRaises(ValueError):
            target_plan(changed)
        original = target_plan(comparison)
        tampered = deepcopy(original)
        tampered["targets"][0]["gross_target"] = "1"
        with self.assertRaises(ValueError):
            target_view(tampered)


class TargetCanonicalReplayTests(unittest.TestCase):
    def test_type_coercion_cannot_alter_target_output(self):
        original = target_plan(annual_compare(annual_fixture()))
        self.assertEqual(original["targets"][0]["long_unfilled"], 0)
        for value in (False, 0.0):
            with self.subTest(value=repr(value)):
                changed = deepcopy(original)
                changed["targets"][0]["long_unfilled"] = value
                # Python equality is not exact JSON identity.
                self.assertEqual(changed, original)
                self.assertNotEqual(oracle_hash(changed), oracle_hash(original))
                with self.assertRaisesRegex(ValueError, "target plan canonical replay mismatch"):
                    replay_targets(changed)
                with self.assertRaises(ValueError):
                    target_view(changed)

    def test_type_coercion_cannot_enter_plan_or_policy_receipt(self):
        comparison = annual_compare(annual_fixture())
        original = target_plan(comparison)
        for mutate in (
            lambda x: x["comparison"].update(issuer_count=8.0),
            lambda x: x["comparison"]["rows"]["7"].update(left_rank=True),
            lambda x: x["research_shortlists"].update(long_unfilled=False),
        ):
            changed = deepcopy(comparison)
            mutate(changed)
            self.assertEqual(changed, comparison)
            self.assertNotEqual(oracle_hash(changed), oracle_hash(comparison))
            with self.assertRaisesRegex(ValueError, "annual comparison canonical replay mismatch"):
                allocation_config_id(changed, **BUDGETS)
            with self.assertRaisesRegex(ValueError, "annual comparison canonical replay mismatch"):
                plan_targets(original["manifest"]["calendar"],
                    original["manifest"]["approval"], [dict(comparison_run=changed,
                    decision_at=DECISION, execution_at=EXECUTION)], **BUDGETS)
            # Even an updated outer manifest hash cannot legitimize the altered output.
            saved = deepcopy(original)
            saved["manifest"]["decisions"][0]["comparison_run"] = changed
            saved["run_id"] = oracle_hash(saved["manifest"])
            with self.assertRaisesRegex(ValueError, "annual comparison canonical replay mismatch"):
                replay_targets(saved)

    def test_valid_saved_run_and_projection_identity_preserved(self):
        # Exact synthetic v1 outputs captured on the prior #159 blob, not a
        # newly calculated expected hash taken from the corrected implementation.
        plan = target_plan(annual_compare(annual_fixture()))
        self.assertEqual(plan["run_id"],
            "0e6b83852f656fc042637287023d78c19e7e3a89e9d4d20fe7911508647d8eb1")
        self.assertEqual(target_view(plan)["target_id"],
            "ac1cd9ff32417805f2e655d9e43c21aa1bc9289e51f987598cadb81d2c346955")
        self.assertEqual(oracle_hash(plan),
            "8f1ecaf1b47b1cbbf59455b6d854ffc524fb0e6de67e5c85eab0a8528b49d04a")
        self.assertEqual(replay_targets(plan), plan)


if __name__ == "__main__":
    unittest.main()
