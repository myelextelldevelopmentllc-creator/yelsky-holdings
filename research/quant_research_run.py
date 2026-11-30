"""Offline annual-to-reviewed-score research composition; no source ingestion.

All inputs and review receipts are caller-supplied. A receipt pins an exact
derived run, not an authenticated human identity or independent rights audit.
"""
from __future__ import annotations

import json

from .quant_annual_factors import FACTORS, calculate_reviewed_factors
from .quant_reliability import _day, _hash, _json, _label, _time
from .quant_reviewed_universe import REVISION_METHOD, score_reviewed_universe

METHOD = "reviewed-annual-research-run-v1"


def _same_cutoffs(bundle, roster):
    return (_day(bundle["as_of"]) == _day(roster["as_of"])
            and all(_time(bundle[key]) == _time(roster[key])
                    for key in ("as_of_public", "as_of_known")))


def _review_floor(bundle, run):
    """Conservative floor includes eligible records responsible for missingness.

    A competing or incomplete revision can change a result without emitting
    any factor. Match the annual engine's eligibility gates and include every
    eligible same-basis review, not just reviews attached to emitted factors.
    """
    decision = _day(bundle["as_of"])
    public, known = (_time(bundle[key]) for key in ("as_of_public", "as_of_known"))
    reviews = [_time(bundle["reviewed_at"])]
    reviews.extend(_time(obs["known_at"]) for obs in run["factors"].values())
    for record in bundle["records"]:
        if (_day(record["period_end"]) > decision
                or _time(record["public_at"]) > public
                or _time(record["known_at"]) > known
                or record["basis"] != bundle["basis"]
                or record["currency"] != bundle["currency"]
                or record["reviewed"] is not True):
            continue
        stamp = _time(record["reviewed_at"])
        if stamp <= known:
            reviews.append(stamp)
    return max(reviews)


def run_annual_research(roster, annual_inputs, strategy, *, history_years):
    """Create one replayable research run using only reviewed annual factors.

    annual_inputs maps every attested member to either an explicit None
    (no annual bundle) or {"bundle": ..., "review": {"run_id": ...,
    "reviewed_at": ..., "evidence": ...}}. A late or stale review is an error,
    not permission to backdate approval. Non-annual strategies are out of scope.
    """
    if type(history_years) is not int or history_years not in (3, 5):
        raise ValueError("explicit three- or five-year history required")
    roster, annual_inputs, strategy = json.loads(_json(
        [roster, annual_inputs, strategy]))
    if not isinstance(annual_inputs, dict):
        raise ValueError("annual inputs must be keyed by issuer")
    members = roster["member_ids"]
    if (not isinstance(members, list) or not members
            or len(members) != len(set(members))):
        raise ValueError("nonempty unique attested roster required")
    ids = {_label(issuer) for issuer in members}
    rows = roster["issuers"]
    if len(rows) != len(ids) or {_label(row["issuer_id"]) for row in rows} != ids:
        raise ValueError("issuer rows must exactly match roster")
    if set(annual_inputs) != ids:
        raise ValueError("annual inputs must explicitly cover entire roster")
    if set(strategy["factors"]) - set(FACTORS):
        raise ValueError("strategy requests unsupported annual factors")

    roster["member_ids"].sort()
    rows.sort(key=lambda row: row["issuer_id"])
    for row in rows:
        if row.get("factors", {}):
            raise ValueError("external factor injection not permitted")
        row["factors"] = {}
        row["classifications"].sort(key=lambda item: item["revision"])
    projected = json.loads(_json(roster))
    annual_runs, provenance = {}, {}
    for row in projected["issuers"]:
        issuer = row["issuer_id"]
        item = annual_inputs[issuer]
        if item is None:
            annual_runs[issuer] = None
            provenance[issuer] = {"annual_run_id": None, "review": None,
                                  "missing": {name: "no_annual_bundle" for name in FACTORS}}
            continue
        if not isinstance(item, dict) or set(item) != {"bundle", "review"}:
            raise ValueError("annual input requires bundle and derived-run review")
        bundle, receipt = item["bundle"], item["review"]
        if bundle["issuer_id"] != issuer or not _same_cutoffs(bundle, roster):
            raise ValueError("annual issuer or cutoff mismatch")
        run = calculate_reviewed_factors(bundle, history_years)
        if (not isinstance(receipt, dict)
                or set(receipt) != {"run_id", "reviewed_at", "evidence"}
                or receipt["run_id"] != run["run_id"]):
            raise ValueError("review must pin exact annual factor run")
        _label(receipt["evidence"])
        review_time = _time(receipt["reviewed_at"])
        earliest = _review_floor(bundle, run)
        if not earliest <= review_time <= _time(roster["as_of_known"]):
            raise ValueError("derived-run review outside eligible knowledge interval")
        annual_inputs[issuer]["bundle"] = run["manifest"]["bundle"]
        annual_runs[issuer] = run
        provenance[issuer] = {"annual_run_id": run["run_id"], "review": receipt,
                              "missing": run["missing"]}
        for name, obs in run["factors"].items():
            row["factors"][name] = [dict(obs, reviewed=True,
                                         reviewed_at=receipt["reviewed_at"],
                                         derived_review_evidence=receipt["evidence"])]

    scored = score_reviewed_universe(projected, strategy, method=REVISION_METHOD)
    # Preserve both formula-level and scoring-level missingness. Do not replace
    # the original scorer's reasons or silently substitute a different basis.
    for issuer, audit in provenance.items():
        audit["scoring_missing"] = scored["scoring"]["results"][issuer]["missing"]
        audit["scoring_reason"] = scored["scoring"]["results"][issuer]["reason"]
        audit["classification"] = scored["evidence_audit"][issuer]
    manifest = {"method": METHOD, "roster": roster, "annual_inputs": annual_inputs,
                "strategy": strategy, "history_years": history_years}
    return {"run_id": _hash(manifest), "manifest": manifest,
            "annual_runs": annual_runs, "reviewed_scoring": scored,
            "provenance": provenance}


def replay_annual_research(run):
    manifest = run["manifest"]
    if manifest["method"] != METHOD or _hash(manifest) != run["run_id"]:
        raise ValueError("research manifest integrity failure")
    rebuilt = run_annual_research(manifest["roster"], manifest["annual_inputs"],
                                  manifest["strategy"],
                                  history_years=manifest["history_years"])
    if rebuilt != run:
        raise ValueError("research replay mismatch")
    return rebuilt
