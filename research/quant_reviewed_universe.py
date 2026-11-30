"""Quant-only reviewed historical peer-universe adapter (offline).

Consumes an explicitly reviewed issuer roster, independent dated classification
and factor records. Never resolves canonical identity or reads live sources.
"""
from __future__ import annotations

from collections import Counter
from datetime import timezone
import json

from .quant_reliability import _day, _hash, _json, _label, _time, score_snapshot

METHOD = "reviewed-peer-universe-v1"
REVISION_METHOD = "reviewed-peer-universe-v2"


def _temporal(record, public, known):
    """An approved record is usable only after publication, knowledge, review."""
    released = _time(record["public_at"])
    observed = _time(record["known_at"])
    if observed < released:
        raise ValueError("local knowledge precedes public availability")
    if record["reviewed"] is not True:
        return "unreviewed", released, observed
    reviewed = _time(record["reviewed_at"])
    if reviewed < observed:
        raise ValueError("review precedes local knowledge")
    if released > public:
        return "not_public_at_cutoff", released, reviewed
    if observed > known:
        return "not_known_at_cutoff", released, reviewed
    if reviewed > known:
        return "not_reviewed_at_cutoff", released, reviewed
    return None, released, reviewed


def _interval(record, decision):
    start = _day(record["valid_from"])
    end = None if record["valid_to"] is None else _day(record["valid_to"])
    if end is not None and end <= start:
        raise ValueError("invalid half-open evidence interval")
    return start <= decision and (end is None or decision < end)


def _unique_revisions(records):
    ids = [_label(row["revision"]) for row in records]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate evidence revision")
    return sorted(records, key=lambda row: row["revision"])


def _classification(records, decision, public, known, scheme):
    candidates = []
    rejected = Counter()
    for row in _unique_revisions(records):
        _label(row["evidence"])
        _label(row["scheme"])
        active = _interval(row, decision)
        reason, released, reviewed = _temporal(row, public, known)
        if row["scheme"] != scheme:
            rejected["scheme_mismatch"] += 1
        elif not active:
            rejected["outside_classification_interval"] += 1
        elif reason:
            rejected[reason] += 1
        else:
            candidates.append((released, reviewed, row))
    if not candidates:
        return None, "no_eligible_classification", dict(rejected)
    latest = max(item[0] for item in candidates)
    matching = [item for item in candidates if item[0] == latest]
    if len(matching) != 1:
        return None, "ambiguous_classification", dict(rejected)
    return matching[0], None, dict(rejected)


def _classification_revision_first(records, decision, public, known, scheme):
    """Resolve reviewed revisions within stable intervals before testing validity.

    A revision may amend either interval boundary; selecting only currently
    active rows first would resurrect superseded classifications.
    """
    lineages = {}
    rejected = Counter()
    for row in _unique_revisions(records):
        _label(row["evidence"])
        _label(row["scheme"])
        lineage = _label(row.get("classification_id"))
        if row.get("status", "active") not in ("active", "revoked"):
            raise ValueError("invalid classification revision status")
        _interval(row, decision)  # validate dates even on inactive records
        reason, released, reviewed = _temporal(row, public, known)
        if row["scheme"] != scheme:
            rejected["scheme_mismatch"] += 1
        elif reason:
            rejected[reason] += 1
        else:
            lineages.setdefault(lineage, []).append((released, reviewed, row))
    active = []
    for versions in lineages.values():
        latest = max(item[0] for item in versions)
        matching = [item for item in versions if item[0] == latest]
        rejected["superseded_classification_revision"] += len(versions) - len(matching)
        if len(matching) != 1:
            # Conservative even if a competing revision looks inactive:
            # its effective interval is itself disputed.
            return None, "ambiguous_classification_revision", {
                key: value for key, value in rejected.items() if value}
        selected = matching[0]
        if selected[2].get("status", "active") == "revoked":
            rejected["revoked_classification_lineage"] += 1
        elif _interval(selected[2], decision):
            active.append(selected)
        else:
            rejected["outside_classification_interval"] += 1
    rejected = {key: value for key, value in rejected.items() if value}
    if not active:
        reason = ("classification_revoked" if rejected.get("revoked_classification_lineage")
                  else "no_eligible_classification")
        return None, reason, rejected
    if len(active) != 1:
        # Separate logical intervals must not overlap at the decision date.
        # Never use latest release to arbitrate different logical histories.
        return None, "overlapping_classification_intervals", rejected
    return active[0], None, rejected


def _factor_records(records, decision, public, known):
    eligible, rejected = [], Counter()
    for row in _unique_revisions(records):
        _label(row["evidence"])
        _label(row["method"])
        period = _day(row["period_end"])
        reason, released, reviewed = _temporal(row, public, known)
        if released.astimezone(timezone.utc).date() < period:
            raise ValueError("factor release predates its period end")
        if period > decision:
            rejected["future_factor_period"] += 1
        elif reason:
            rejected[reason] += 1
        else:
            projected = dict(row)
            # The downstream ranker knows only public/known; enforce reviewed
            # availability by using the later, review-gated knowledge instant.
            projected["known_at"] = row["reviewed_at"]
            eligible.append(projected)
    return eligible, dict(rejected)


def score_reviewed_universe(snapshot, strategy, *, method=METHOD):
    """Project reviewed evidence into the existing exact midrank engine.

    Legacy v1 remains available for existing synthetic replay. New revision-
    aware callers must explicitly select REVISION_METHOD (v2).

    The reviewed roster is a caller attestation, not a discovery mechanism.
    A missing/ineligible membership for any attested member aborts the run,
    rather than silently narrowing the historical denominator.
    """
    if method not in (METHOD, REVISION_METHOD):
        raise ValueError("unsupported reviewed universe method")
    snapshot, strategy = json.loads(_json(snapshot)), json.loads(_json(strategy))
    decision = _day(snapshot["as_of"])
    public = _time(snapshot["as_of_public"])
    known = _time(snapshot["as_of_known"])
    if max(public.astimezone(timezone.utc).date(),
           known.astimezone(timezone.utc).date()) > decision:
        raise ValueError("cutoff after decision date")
    scheme = _label(snapshot["classification_scheme"])
    _label(snapshot["universe_version"])
    _label(snapshot["evidence"])
    reason, _, _ = _temporal(snapshot, public, known)
    if snapshot["complete_reviewed"] is not True or reason:
        raise ValueError("universe review unavailable at cutoffs")
    roster = snapshot["member_ids"]
    if not isinstance(roster, list) or not roster:
        raise ValueError("explicit nonempty historical roster required")
    ids = [_label(item) for item in roster]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate roster issuer")
    rows = snapshot["issuers"]
    row_ids = [_label(row["issuer_id"]) for row in rows]
    if len(row_ids) != len(set(row_ids)) or set(ids) != set(row_ids):
        raise ValueError("issuer evidence must exactly match reviewed roster")

    snapshot["member_ids"].sort()
    rows.sort(key=lambda row: row["issuer_id"])
    projected = {key: snapshot[key] for key in
                 ("as_of", "as_of_public", "as_of_known", "universe_version",
                  "complete_reviewed", "public_at", "evidence")}
    projected["known_at"] = snapshot["reviewed_at"]
    projected["classification_scheme"] = scheme
    projected["issuers"] = []
    audit = {}
    for row in rows:
        issuer = row["issuer_id"]
        membership = row["membership"]
        _label(membership["evidence"])
        _label(membership["revision"])
        membership_reason, release, review = _temporal(membership, public, known)
        if membership_reason or not _interval(membership, decision):
            raise ValueError("roster membership not established at cutoff: " + issuer)
        row["classifications"] = _unique_revisions(row["classifications"])
        selector = (_classification_revision_first if method == REVISION_METHOD
                    else _classification)
        selected, classification_reason, rejected = selector(
            row["classifications"], decision, public, known, scheme)
        entry = {"issuer_id": issuer, "valid_from": membership["valid_from"],
                 "valid_to": membership["valid_to"],
                 "public_at": membership["public_at"],
                 "known_at": membership["reviewed_at"],
                 "evidence": membership["evidence"],
                 "category": "unknown_classification", "sector": None, "country": None,
                 "factors": {}}
        details = {"membership_revision": membership["revision"],
                   "classification_revision": None,
                   "classification_reason": classification_reason,
                   "classification_rejections": rejected, "factor_rejections": {}}
        if method == REVISION_METHOD:
            details["classification_id"] = None
        if selected is not None:
            released, reviewed, classification = selected
            if method == REVISION_METHOD:
                details["classification_id"] = classification["classification_id"]
                entry["classification_id"] = classification["classification_id"]
            entry["category"] = _label(classification["category"])
            for field in ("sector", "country"):
                entry[field] = (None if classification[field] is None
                                else _label(classification[field]))
            if released > release:
                entry["public_at"] = classification["public_at"]
            if reviewed > review:
                entry["known_at"] = classification["reviewed_at"]
            entry["classification_evidence"] = classification["evidence"]
            details["classification_revision"] = classification["revision"]
        # Preserve an unavailable classification as an explicit excluded row.
        # Never use a later/current classification to fill it.
        for name, records in row["factors"].items():
            _label(name)
            row["factors"][name] = _unique_revisions(records)
            usable, excluded = _factor_records(records, decision, public, known)
            entry["factors"][name] = usable
            details["factor_rejections"][name] = excluded
        projected["issuers"].append(entry)
        audit[issuer] = details

    scoring = score_snapshot(projected, strategy)
    manifest = {"method": method, "snapshot": snapshot, "strategy": strategy}
    return {"run_id": _hash(manifest), "manifest": manifest,
            "scoring": scoring, "evidence_audit": audit,
            "roster_count": len(ids),
            "classification_count": sum(
                item["classification_revision"] is not None for item in audit.values()),
            "scored_count": sum(row["score"] is not None
                                for row in scoring["results"].values())}


def replay_reviewed_universe(run):
    manifest = run["manifest"]
    if manifest["method"] not in (METHOD, REVISION_METHOD) or _hash(manifest) != run["run_id"]:
        raise ValueError("reviewed universe manifest integrity failure")
    rebuilt = score_reviewed_universe(manifest["snapshot"], manifest["strategy"],
                                      method=manifest["method"])
    if rebuilt != run:
        raise ValueError("reviewed universe replay mismatch")
    return rebuilt
