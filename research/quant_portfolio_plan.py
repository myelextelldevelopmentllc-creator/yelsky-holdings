"""Offline issuer-level target allocation, bound to replayed research decisions.

Not a holding, order, fill, security mapping or performance calculation.
"""
from datetime import timezone
from fractions import Fraction
import json

from .quant_annual_comparison import decision_results, replay_annual_comparison
from .quant_reliability import _hash, _json, _label, _number, _time
from .quant_signal_schedule import validate_schedule

METHOD = "reviewed-issuer-target-plan-v1"


def _policy(view, long_budget, short_budget):
    limits = view["shortlist_limits"]
    if not isinstance(limits, dict) or set(limits) != {"long", "short"}:
        raise ValueError("explicit long and short shortlist limits required")
    # Keep exact slot allocations. Abstention cannot concentrate the
    # remaining selected issuers by silently reallocating empty slots.
    a, b = _number(long_budget), _number(short_budget)
    if a <= 0 or b <= 0 or a + b > 1:
        raise ValueError("positive side budgets and gross target at most one required")
    return {"method": METHOD, "left_strategy_config_id": view["left_strategy_config_id"],
            "right_strategy_config_id": view["right_strategy_config_id"],
            "history_years": view["history_years"], "shortlist_limits": limits,
            "long_budget": str(a), "short_budget": str(b)}


def _validated_decision(comparison_run):
    # Legacy replay compares Python values, where True == 1 and 0 == 0.0.
    # Require the exact canonical JSON envelope at this newer boundary;
    # never embed an altered derived result in a reviewed target manifest.
    rebuilt = replay_annual_comparison(comparison_run)
    if _json(rebuilt) != _json(comparison_run):
        raise ValueError("annual comparison canonical replay mismatch")
    return decision_results(rebuilt)


def allocation_config_id(comparison_run, *, long_budget, short_budget):
    return _hash(_policy(_validated_decision(comparison_run), long_budget, short_budget))


def plan_targets(calendar, approval, decisions, *, long_budget, short_budget):
    """Validate research decisions and plan signed equal-slot issuer targets.

    Approval is a caller-supplied receipt for the exact strategy pair and
    allocation policy. Schedule evidence remains caller-attested. Each
    decision supplies a complete comparison run and intended timestamps;
    identifiers, cutoffs and strategy configuration are derived, not trusted.
    """
    calendar, approval, decisions = json.loads(_json([calendar, approval, decisions]))
    if not isinstance(decisions, list) or not decisions:
        raise ValueError("nonempty explicit research decision sequence required")
    if not isinstance(approval, dict) or set(approval) != {
            "config_id", "known_at", "reviewed_at", "evidence"}:
        raise ValueError("exact allocation approval receipt required")
    _label(approval["evidence"])
    signals, targets = [], []
    for item in decisions:
        if not isinstance(item, dict) or set(item) != {
                "comparison_run", "decision_at", "execution_at"}:
            raise ValueError("decision must contain comparison run and timing only")
        view = _validated_decision(item["comparison_run"])
        policy = _policy(view, long_budget, short_budget)
        config_id = _hash(policy)
        if approval["config_id"] != config_id:
            raise ValueError("allocation approval does not match exact strategy pair and policy")
        shortlist = view["research_shortlists"]
        if shortlist is None:
            raise ValueError("research shortlists required")
        signals.append({key: view[key] for key in
                        ("decision_id", "as_of", "as_of_public", "as_of_known")})
        signals[-1].update(strategy_config_id=config_id,
                           decision_at=item["decision_at"],
                           execution_at=item["execution_at"])
        weights = {}
        gross = {}
        unused = {}
        for side, sign in (("long", 1), ("short", -1)):
            ids = shortlist[side]
            limit = policy["shortlist_limits"][side]
            budget = Fraction(policy[side + "_budget"])
            slot = budget / limit
            if len(ids) > limit or len(ids) != len(set(ids)):
                raise ValueError("invalid shortlist allocation")
            for issuer in ids:
                if issuer in weights:
                    raise ValueError("conflicting target issuer")
                weights[issuer] = str(sign * slot)
            gross[side] = slot * len(ids)
            unused[side] = str(budget - gross[side])
        targets.append({"decision_id": view["decision_id"],
                        "execution_at": item["execution_at"],
                        "issuer_target_weights": weights,
                        "gross_target": str(gross["long"] + gross["short"]),
                        "net_target": str(gross["long"] - gross["short"]),
                        "unallocated_long_budget": unused["long"],
                        "unallocated_short_budget": unused["short"],
                        "long_unfilled": shortlist["long_unfilled"],
                        "short_unfilled": shortlist["short_unfilled"]})
    timing = validate_schedule(calendar, approval, signals)
    for target, session in zip(targets, timing["schedule"]):
        # Equivalent offset spellings are normalized to the calendar record.
        target["execution_at"] = session["execution_at"]
    manifest = {"method": METHOD, "calendar": timing["manifest"]["calendar"],
                "approval": approval, "decisions": decisions,
                "long_budget": long_budget, "short_budget": short_budget}
    return {"run_id": _hash(manifest), "manifest": manifest,
            "schedule_run_id": timing["run_id"], "targets": targets}


def replay_targets(run):
    manifest = run["manifest"]
    if manifest["method"] != METHOD or _hash(manifest) != run["run_id"]:
        raise ValueError("target plan manifest integrity failure")
    rebuilt = plan_targets(manifest["calendar"], manifest["approval"], manifest["decisions"],
                           long_budget=manifest["long_budget"], short_budget=manifest["short_budget"])
    if _json(rebuilt) != _json(run):
        raise ValueError("target plan canonical replay mismatch")
    return rebuilt


def decision_target(run, *, decision_id):
    """Replay the audit plan and project exactly one historical target.

    The returned identity hashes only the selected, eligible decision and
    its policy, review and relevant next-session calendar evidence. Do not
    expose the full plan/schedule hashes, later decisions, or raw inputs.
    Full replay requires audit access; this is not an authorization layer.
    """
    checked = replay_targets(run)
    manifest = checked["manifest"]
    for item, target in zip(manifest["decisions"], checked["targets"]):
        if target["decision_id"] != decision_id:
            continue
        view = decision_results(item["comparison_run"])
        policy = _policy(view, manifest["long_budget"], manifest["short_budget"])
        calendar = manifest["calendar"]
        execution_day = _time(target["execution_at"]).astimezone(timezone.utc).date().isoformat()
        # Include the decision date, intervening closed dates and the
        # execution session; exclude unrelated later calendar entries.
        days = [{key: row[key] for key in ("date", "status", "open", "close", "evidence")}
                for row in calendar["days"] if view["as_of"] <= row["date"] <= execution_day]
        calendar_view = {key: calendar[key] for key in
                         ("calendar_id", "evidence", "public_at", "known_at", "reviewed_at")}
        calendar_view["days"] = days
        result = {"method": "reviewed-decision-target-v1", "policy": policy,
                  "approval": manifest["approval"], "calendar": calendar_view,
                  "decision_at": item["decision_at"],
                  "as_of": view["as_of"], "as_of_public": view["as_of_public"],
                  "as_of_known": view["as_of_known"], **target}
        return dict(result, target_id=_hash(result))
    raise ValueError("decision not present in validated target plan")
