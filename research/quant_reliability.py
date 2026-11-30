"""Offline, issuer-level quantitative scoring pilot (QUANT-019–024).

No data retrieval, canonical-ID resolution, database writes or runtime wiring.
All inputs are synthetic or explicitly reviewed by the caller.
"""
from __future__ import annotations

from bisect import bisect_left, bisect_right
from collections import defaultdict
from datetime import date, datetime, timezone
from fractions import Fraction
import hashlib
import json
import re

METHOD = "reviewed-issuer-midrank-v1"
SCOPES = {"sector_country", "sector", "country", "category"}


def _day(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("expected ISO calendar date")
    return date.fromisoformat(value)


def _time(value):
    if not isinstance(value, str):
        raise ValueError("expected offset-aware timestamp")
    result = datetime.fromisoformat(value)
    if result.utcoffset() is None:
        raise ValueError("timestamp needs an offset")
    return result


def _number(value):
    # JSON floats, bools, NaN and infinity are deliberately rejected.
    if type(value) is int:
        return Fraction(value)
    if isinstance(value, str) and re.fullmatch(r"[+-]?\d+(?:\.\d+)?", value):
        return Fraction(value)
    raise ValueError("expected integer or finite decimal string")


def _label(value):
    if not isinstance(value, str) or not value.strip():
        raise ValueError("expected nonempty identifier or evidence")
    return value


def _positive_int(value):
    if type(value) is not int or value < 1:
        raise ValueError("expected positive integer")
    return value


def _available(record, public, known):
    return _time(record["public_at"]) <= public and _time(record["known_at"]) <= known


def _json(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), allow_nan=False)


def _hash(value):
    return hashlib.sha256(_json(value).encode("utf-8")).hexdigest()


def _quantile(sorted_values, p):
    index = p * (len(sorted_values) - 1)
    lo = index.numerator // index.denominator
    hi = min(lo + 1, len(sorted_values) - 1)
    return sorted_values[lo] + (sorted_values[hi] - sorted_values[lo]) * (index - lo)


def _prepare_peers(values, clip):
    ordered = sorted(values)
    bounds = None
    if clip:
        lo = _quantile(ordered, Fraction(1, 100))
        hi = _quantile(ordered, Fraction(99, 100))
        bounds = (lo, hi)
        ordered = [min(hi, max(lo, x)) for x in ordered]
    return ordered, bounds


def _rank(value, peers, direction, bounds):
    if bounds is not None:
        value = min(bounds[1], max(bounds[0], value))
    left, right = bisect_left(peers, value), bisect_right(peers, value)
    rank = Fraction(50 * (left + right), len(peers))
    return rank if direction == "higher" else 100 - rank


def _select(records, as_of, public, known, max_age, method):
    candidates = []
    mismatch = False
    ids = set()
    for record in records:
        revision = _label(record["revision"])
        if revision in ids:
            raise ValueError("duplicate factor revision")
        ids.add(revision)
        _label(record["evidence"])
        period = _day(record["period_end"])
        available = _available(record, public, known)
        value = None if record["value"] is None else _number(record["value"])
        if period <= as_of and available:
            if _label(record["method"]) == method:
                candidates.append((period, _time(record["public_at"]), revision, value))
            else:
                mismatch = True
    if not candidates:
        return None, "method_mismatch" if mismatch else "no_eligible_observation"
    # Most recent eligible period, then latest public revision. Do not resolve
    # equally timed competing revisions by ingestion order or arbitrary ID.
    latest = max((row[0], row[1]) for row in candidates)
    selected = [row for row in candidates if row[:2] == latest]
    if len(selected) != 1:
        return None, "ambiguous_revision"
    period, _, revision, value = selected[0]
    if (as_of - period).days > max_age:
        return None, "stale_observation"
    if value is None:
        return None, "missing_value"
    return (value, revision), None


def _cohort_key(row, scope):
    key = [row["category"]]
    if scope in ("sector", "sector_country"):
        if not row["sector"]:
            return None
        key.append(row["sector"])
    if scope in ("country", "sector_country"):
        if not row["country"]:
            return None
        key.append(row["country"])
    return tuple(key)


def score_snapshot(snapshot, strategy):
    """Return deterministic JSON-compatible results and a replay manifest.

    Snapshot must attest complete reviewed issuer membership for the specified
    decision date; the pilot cannot independently verify that attestation.
    Factor values must already use the strategy's declared methodology.
    """
    # Round trip prevents mutation by the caller after the run is returned.
    snapshot, strategy = json.loads(_json(snapshot)), json.loads(_json(strategy))
    as_of = _day(snapshot["as_of"])
    public, known = _time(snapshot["as_of_public"]), _time(snapshot["as_of_known"])
    if public.astimezone(timezone.utc).date() > as_of or known.astimezone(timezone.utc).date() > as_of:
        # Require the caller to use a consistent UTC decision calendar.
        raise ValueError("cutoff after decision date")
    _label(snapshot["universe_version"])
    _label(snapshot["evidence"])
    if snapshot["complete_reviewed"] is not True or not _available(snapshot, public, known):
        raise ValueError("reviewed universe unavailable at cutoffs")
    _label(strategy["version"])
    if strategy["side"] not in ("long", "short"):
        raise ValueError("invalid research side")
    min_peers = _positive_int(strategy["min_peers"])
    if min_peers < 5:
        raise ValueError("min_peers must be at least five")
    coverage = _number(strategy["min_coverage"])
    if not 0 < coverage <= 1:
        raise ValueError("invalid coverage")
    scopes = strategy["scopes"]
    if (not isinstance(scopes, list) or not scopes or
            any(s not in SCOPES for s in scopes) or len(set(scopes)) != len(scopes)):
        raise ValueError("invalid explicit cohort order")
    clip = strategy["winsorize_1_99"]
    if type(clip) is not bool:
        raise ValueError("winsorization must be explicit")
    specs = strategy["factors"]
    if not isinstance(specs, dict) or not specs:
        raise ValueError("at least one factor required")
    weights = {}
    for name, spec in specs.items():
        _label(name)
        _label(spec["method"])
        weights[name] = _number(spec["weight"])
        if weights[name] <= 0 or spec["direction"] not in ("higher", "lower"):
            raise ValueError("invalid weight or direction")
        _positive_int(spec["max_age_days"])
    if sum(weights.values()) != 1:
        raise ValueError("weights must sum to one exactly")

    rows, values, reasons = {}, {}, {}
    for row in snapshot["issuers"]:
        issuer = _label(row["issuer_id"])
        if issuer in rows:
            raise ValueError("duplicate issuer; resolve cross-listings upstream")
        rows[issuer] = row
        _label(row["evidence"])
        _label(row["category"])
        for key in ("sector", "country"):
            if row[key] is not None:
                _label(row[key])
        start = _day(row["valid_from"])
        end = None if row["valid_to"] is None else _day(row["valid_to"])
        if end is not None and end <= start:
            raise ValueError("invalid membership interval")
        if not _available(row, public, known):
            reasons[issuer] = "membership_not_known_at_cutoff"
        elif not start <= as_of or (end is not None and as_of >= end):
            reasons[issuer] = "outside_membership_interval"
        elif row["category"] != "operating":
            reasons[issuer] = "unsupported_business_category"
        else:
            values[issuer] = {}
            for name, spec in specs.items():
                records = row["factors"].get(name, [])
                values[issuer][name] = _select(records, as_of, public, known,
                                               spec["max_age_days"], spec["method"])

    # Precompute each factor's observed peer population once. This avoids
    # quadratic rescans while keeping the cohort denominator factor-specific.
    groups = defaultdict(list)
    for issuer, observations in values.items():
        for name, (observation, _) in observations.items():
            if observation is None:
                continue
            for scope in scopes:
                key = _cohort_key(rows[issuer], scope)
                if key is not None:
                    groups[(name, scope, key)].append(observation[0])
    prepared = {key: _prepare_peers(group, clip)
                for key, group in groups.items() if len(group) >= min_peers}

    results = {}
    for issuer, row in sorted(rows.items()):
        components, missing = {}, {}
        reason = reasons.get(issuer)
        total, covered = Fraction(0), Fraction(0)
        if reason is None:
            for name, spec in specs.items():
                observation, missing_reason = values[issuer][name]
                if missing_reason:
                    missing[name] = missing_reason
                    continue
                value, revision = observation
                for scope in scopes:
                    key = _cohort_key(row, scope)
                    group = prepared.get((name, scope, key))
                    if group is not None:
                        peers, bounds = group
                        break
                else:
                    missing[name] = "insufficient_valid_peers"
                    continue
                percentile = _rank(value, peers, spec["direction"], bounds)
                weight = weights[name]
                covered += weight
                total += weight * percentile
                components[name] = {"value": str(value), "revision": revision,
                                    "percentile": str(percentile), "weight": str(weight),
                                    "peer_count": len(peers), "cohort": scope,
                                    "cohort_key": list(key),
                                    "clip_bounds": [str(x) for x in bounds] if bounds else None}
            if covered < coverage:
                reason = "insufficient_factor_coverage"
        results[issuer] = {"score": str(total / covered) if reason is None else None,
                           "covered_weight": str(covered), "reason": reason,
                           "components": components, "missing": missing, "rank": None}
    # Equal exact scores share competition rank; issuer ID only sorts display.
    ranked = sorted((key for key in results if results[key]["score"] is not None),
                    key=lambda key: (-Fraction(results[key]["score"]), key))
    previous = None
    for index, key in enumerate(ranked, 1):
        score = results[key]["score"]
        if score != previous:
            rank = index
        results[key]["rank"] = rank
        previous = score

    # Canonicalize order of logically unordered inputs, including revisions.
    snapshot["issuers"].sort(key=lambda row: row["issuer_id"])
    for row in snapshot["issuers"]:
        for records in row["factors"].values():
            records.sort(key=lambda item: item["revision"])
    manifest = {"method": METHOD, "snapshot": snapshot, "strategy": strategy}
    return {"run_id": _hash(manifest), "manifest": manifest, "results": results}


def replay(run):
    """Recompute exact results, rejecting changed input or stored output."""
    manifest = run["manifest"]
    if manifest["method"] != METHOD or _hash(manifest) != run["run_id"]:
        raise ValueError("manifest integrity failure")
    rebuilt = score_snapshot(manifest["snapshot"], manifest["strategy"])
    if rebuilt != run:
        raise ValueError("replay mismatch")
    return rebuilt
