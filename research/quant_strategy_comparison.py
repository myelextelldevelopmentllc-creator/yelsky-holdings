"""Offline comparison of custom research strategies on one identical snapshot.

Uses the merged exact midrank engine. No trading, prices, portfolio sizing,
canonical source adapter, or runtime activation.
"""
from __future__ import annotations

from fractions import Fraction
import json

from .quant_reliability import _hash, _json, _label, replay, score_snapshot

METHOD = "same-snapshot-strategy-comparison-v1"


def _ranks(results, ids):
    """Competition ranks on the common scored set; not re-normalized factors."""
    order = sorted(ids, key=lambda key: (-Fraction(results[key]["score"]), key))
    ranks = {}
    previous = None
    for position, issuer in enumerate(order, 1):
        score = Fraction(results[issuer]["score"])
        if score != previous:
            rank = position
        ranks[issuer] = rank
        previous = score
    return ranks


def _ratio(numerator, denominator):
    return str(Fraction(numerator, denominator)) if denominator else None


def _compare(left, right):
    if left["manifest"]["snapshot"] != right["manifest"]["snapshot"]:
        raise ValueError("comparison requires identical complete input snapshots")
    a, b = left["results"], right["results"]
    ids = set(a)
    if ids != set(b):
        raise ValueError("comparison requires identical issuer sets")
    a_scored = {key for key in ids if a[key]["score"] is not None}
    b_scored = {key for key in ids if b[key]["score"] is not None}
    common = a_scored & b_scored
    union = a_scored | b_scored
    a_ranks, b_ranks = _ranks(a, common), _ranks(b, common)
    rows = {}
    for issuer in sorted(ids):
        x, y = a[issuer], b[issuer]
        common_scored = issuer in common
        rows[issuer] = {
            "left_score": x["score"], "right_score": y["score"],
            "left_rank": x["rank"], "right_rank": y["rank"],
            "left_common_rank": a_ranks.get(issuer),
            "right_common_rank": b_ranks.get(issuer),
            "common_rank_change": a_ranks[issuer] - b_ranks[issuer] if common_scored else None,
            "left_covered_weight": x["covered_weight"], "right_covered_weight": y["covered_weight"],
            "left_reason": x["reason"], "right_reason": y["reason"],
            "left_missing": x["missing"], "right_missing": y["missing"],
            "coverage": ("both" if common_scored else "left_only" if issuer in a_scored
                         else "right_only" if issuer in b_scored else "neither"),
        }
    return {
        "issuer_count": len(ids), "left_scored": len(a_scored),
        "right_scored": len(b_scored), "both_scored": len(common),
        "left_only": len(a_scored - b_scored), "right_only": len(b_scored - a_scored),
        "neither_scored": len(ids - union),
        "common_share_of_universe": _ratio(len(common), len(ids)),
        "scored_set_jaccard": _ratio(len(common), len(union)),
        "mean_absolute_common_rank_change": (
            str(Fraction(sum(abs(a_ranks[key] - b_ranks[key]) for key in common), len(common)))
            if common else None),
        "rows": rows,
    }


def _top(results, count):
    """Never silently break a score tie to fill a research shortlist."""
    eligible = sorted((key for key, row in results.items() if row["score"] is not None),
                      key=lambda key: (-Fraction(results[key]["score"]), key))
    chosen, boundary = [], []
    i = 0
    while i < len(eligible) and len(chosen) < count:
        j = i + 1
        score = Fraction(results[eligible[i]]["score"])
        while j < len(eligible) and Fraction(results[eligible[j]]["score"]) == score:
            j += 1
        group = eligible[i:j]
        if len(chosen) + len(group) > count:
            boundary = group
            break
        chosen.extend(group)
        i = j
    return chosen, boundary, len(eligible)


def _shortlists(left, right, limits):
    if not isinstance(limits, dict) or set(limits) != {"long", "short"} or any(
            type(v) is not int or v < 1 for v in limits.values()):
        raise ValueError("positive integer long and short research limits required")
    if (left["manifest"]["strategy"]["side"], right["manifest"]["strategy"]["side"]) != ("long", "short"):
        raise ValueError("shortlists require left long and right short strategies")
    long, long_ties, long_eligible = _top(left["results"], limits["long"])
    short, short_ties, short_eligible = _top(right["results"], limits["short"])
    conflicts = set(long) & set(short)
    # Conflicting signals abstain on both sides. No automatic backfill;
    # selection must not descend the ranks merely to force a full basket.
    long = [key for key in long if key not in conflicts]
    short = [key for key in short if key not in conflicts]
    return {
        "long": long, "short": short, "conflicts": sorted(conflicts),
        "long_boundary_ties": long_ties, "short_boundary_ties": short_ties,
        "long_scored": long_eligible, "short_scored": short_eligible,
        "long_unfilled": limits["long"] - len(long),
        "short_unfilled": limits["short"] - len(short),
    }


def compare_runs(left, right, shortlist_limits=None):
    """Replay both supplied runs before accepting comparison or selection.

    A rank delta is descriptive, not a forecast or evidence of economic
    comparability across different factor definitions or peer cohorts.
    """
    left, right = replay(left), replay(right)
    limits = json.loads(_json(shortlist_limits))
    comparison = _compare(left, right)
    shortlist = None if limits is None else _shortlists(left, right, limits)
    manifest = {"method": METHOD, "left": left, "right": right, "shortlist_limits": limits}
    return {"run_id": _hash(manifest), "manifest": manifest,
            "comparison": comparison, "research_shortlists": shortlist}


def compare_strategies(snapshot, left_strategy, right_strategy, shortlist_limits=None):
    """Apply independent strategy versions to the same frozen inputs."""
    snapshot = json.loads(_json(snapshot))
    return compare_runs(score_snapshot(snapshot, left_strategy),
                        score_snapshot(snapshot, right_strategy), shortlist_limits)


def replay_comparison(run):
    manifest = run["manifest"]
    if manifest["method"] != METHOD or _hash(manifest) != run["run_id"]:
        raise ValueError("comparison manifest integrity failure")
    rebuilt = compare_runs(manifest["left"], manifest["right"], manifest["shortlist_limits"])
    if rebuilt != run:
        raise ValueError("comparison replay mismatch")
    return rebuilt
