"""Offline comparison of two fully reviewed annual research runs.

No trading, positions, return calculations, source ingestion or runtime wiring.
Full manifests are audit-only and may contain ineligible historical inputs.
"""
from __future__ import annotations

from .quant_reliability import _hash
from .quant_research_run import run_annual_research, replay_annual_research
from .quant_strategy_comparison import compare_runs

METHOD = "reviewed-annual-strategy-comparison-v1"


def compare_annual_research_runs(left, right, shortlist_limits=None):
    """Compare only the same complete original evidence and approval receipts.

    Replaying the outer runs prevents a valid inner score from laundering
    altered financial evidence, missingness or classification provenance.
    The full audit input must match, even where differences would not change
    the projected eligible snapshot or the final scores.
    """
    left, right = replay_annual_research(left), replay_annual_research(right)
    a, b = left["manifest"], right["manifest"]
    for field in ("roster", "annual_inputs", "history_years"):
        if a[field] != b[field]:
            raise ValueError("annual comparison requires identical " + field)
    if left["annual_runs"] != right["annual_runs"]:
        raise ValueError("annual factor replay differs")
    result = compare_runs(left["reviewed_scoring"]["scoring"],
                          right["reviewed_scoring"]["scoring"], shortlist_limits)
    manifest = {"method": METHOD, "left": left, "right": right,
                "shortlist_limits": result["manifest"]["shortlist_limits"]}
    # The inner comparison is deterministically rebuilt from the pinned
    # outer runs; avoid storing its full duplicate manifest a third time.
    return {"run_id": _hash(manifest), "manifest": manifest,
            "left_run_id": left["run_id"], "right_run_id": right["run_id"],
            "comparison_run_id": result["run_id"],
            "comparison": result["comparison"],
            "research_shortlists": result["research_shortlists"]}


def run_annual_comparison(roster, annual_inputs, left_strategy, right_strategy,
                          *, history_years, shortlist_limits=None):
    """Run two strategies on one reviewed annual input set."""
    left = run_annual_research(roster, annual_inputs, left_strategy,
                               history_years=history_years)
    right = run_annual_research(roster, annual_inputs, right_strategy,
                                history_years=history_years)
    return compare_annual_research_runs(left, right, shortlist_limits)


def replay_annual_comparison(run):
    manifest = run["manifest"]
    if manifest["method"] != METHOD or _hash(manifest) != run["run_id"]:
        raise ValueError("annual comparison manifest integrity failure")
    rebuilt = compare_annual_research_runs(manifest["left"], manifest["right"],
                                           manifest["shortlist_limits"])
    if rebuilt != run:
        raise ValueError("annual comparison replay mismatch")
    return rebuilt


def _strategy_config_id(strategy):
    """Pin the defined scoring configuration, not arbitrary extra metadata."""
    fields = ("version", "side", "min_peers", "min_coverage", "scopes",
              "winsorize_1_99")
    config = {key: strategy[key] for key in fields}
    config["factors"] = {name: {key: spec[key] for key in
                               ("weight", "direction", "max_age_days", "method")}
                         for name, spec in strategy["factors"].items()}
    return _hash(config)


def decision_results(run):
    """Return only validated scores, ranks and research shortlist diagnostics.

    Never forward full manifests, raw annual observations or evidence-audit
    rejection counts to a historical decision-time consumer. This is a
    data-shape boundary, not access control or proof of review authenticity.
    """
    checked = replay_annual_comparison(run)
    left = checked["manifest"]["left"]["manifest"]
    right = checked["manifest"]["right"]["manifest"]
    roster = left["roster"]
    # Do not expose the audit run hash: it changes when ineligible evidence
    # changes and would itself be a historical decision-time side channel.
    view = {"method": METHOD,
            "as_of": roster["as_of"], "as_of_public": roster["as_of_public"],
            "as_of_known": roster["as_of_known"],
            "left_strategy_version": left["strategy"]["version"],
            "right_strategy_version": right["strategy"]["version"],
            "left_strategy_config_id": _strategy_config_id(left["strategy"]),
            "right_strategy_config_id": _strategy_config_id(right["strategy"]),
            "history_years": left["history_years"],
            "shortlist_limits": checked["manifest"]["shortlist_limits"],
            "comparison": checked["comparison"],
            "research_shortlists": checked["research_shortlists"]}
    return dict(view, decision_id=_hash(view))
