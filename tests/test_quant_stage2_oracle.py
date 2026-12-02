"""Stage 2 independent arithmetic oracles; synthetic only, not market coverage."""
from copy import deepcopy
from fractions import Fraction as F
from hashlib import sha256
import json
import random
import unittest

from research.quant_reliability import score_snapshot, replay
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


if __name__ == "__main__":
    unittest.main()
