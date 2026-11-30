"""Offline point-in-time evaluation of explicitly reviewed relationship evidence.

This is a projection over caller-supplied evidence and review events, not a
second entity registry, ingestion job, or production graph. Legacy v1 rows
need verified publication and local receipt metadata before conversion.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import urlsplit

from .relationship_graph import KINDS


def instant(value):
    if not isinstance(value, str):
        raise ValueError("timestamp_required")
    dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        raise ValueError("timezone_required")
    return dt.astimezone(timezone.utc)


def required(*values):
    if not all(isinstance(v, str) and v.strip() for v in values):
        raise ValueError("nonempty_text_required")


def edge_key(source, target, kind):
    required(source, target)
    if source == target or kind not in KINDS:
        raise ValueError("invalid_relationship")
    # Competition is symmetric; supply, manufacture and ownership are directed.
    if kind == "competes_with":
        source, target = sorted((source, target))
    return source, target, kind


@dataclass(frozen=True)
class Evidence:
    evidence_id: str
    source: str
    target: str
    kind: str
    url: str
    label: str
    public_at: str
    known_at: str
    effective_from: str | None = None
    effective_until: str | None = None
    polarity: str = "supports"

    def __post_init__(self):
        required(self.evidence_id, self.url, self.label)
        edge_key(self.source, self.target, self.kind)
        parsed = urlsplit(self.url)
        if (parsed.scheme != "https" or not parsed.hostname or
                parsed.username or parsed.password or
                any(c.isspace() or ord(c) < 32 for c in self.url)):
            raise ValueError("invalid_evidence_url")
        if instant(self.known_at) < instant(self.public_at):
            raise ValueError("knowledge_precedes_publication")
        if self.polarity not in ("supports", "contradicts"):
            raise ValueError("invalid_polarity")
        start = instant(self.effective_from) if self.effective_from is not None else None
        end = instant(self.effective_until) if self.effective_until is not None else None
        if start is not None and end is not None and start >= end:
            raise ValueError("invalid_effective_interval")

    @property
    def key(self):
        return edge_key(self.source, self.target, self.kind)


@dataclass(frozen=True)
class Review:
    event_id: str
    evidence_id: str
    known_at: str
    decision: str
    reviewer: str
    note: str

    def __post_init__(self):
        required(self.event_id, self.evidence_id, self.reviewer, self.note)
        instant(self.known_at)
        if self.decision not in ("confirmed", "rejected", "revoked"):
            raise ValueError("invalid_review_decision")


def _unique(records, field):
    result = {}
    for record in records:
        key = getattr(record, field)
        if key in result and result[key] != record:
            raise ValueError("conflicting_immutable_id")
        result[key] = record
    return result


def snapshot(evidence, reviews, *, public_cutoff, knowledge_cutoff, effective_at):
    """Return grouped claims and audit statuses; no unknown interval is active.

    A revocation withdraws one evidence item, not the underlying relationship.
    Contradiction requires independently confirmed counterevidence, not a
    rejected extraction. Effective bounds are half-open and must both be known
    to assert historical activity. Unknown bounds remain separately visible.
    """
    public, knowledge, effective = map(instant, (public_cutoff, knowledge_cutoff, effective_at))
    records = _unique(evidence, "evidence_id")
    events = _unique(reviews, "event_id")
    by_id = {}
    for event in events.values():
        record = records.get(event.evidence_id)
        if record is None or instant(event.known_at) < instant(record.known_at):
            raise ValueError("review_without_prior_evidence")
        by_id.setdefault(event.evidence_id, []).append(event)
    grouped = {}
    for record in records.values():
        if instant(record.public_at) > public or instant(record.known_at) > knowledge:
            continue
        history = sorted(by_id.get(record.evidence_id, ()), key=lambda e: instant(e.known_at))
        # Conflicting decisions at the same timestamp have no defensible order.
        prior = None
        for event in history:
            if prior and instant(prior.known_at) == instant(event.known_at):
                raise ValueError("ambiguous_review_order")
            if event.decision == "revoked" and (prior is None or prior.decision != "confirmed"):
                raise ValueError("revocation_requires_confirmation")
            prior = event
        visible = [event for event in history if instant(event.known_at) <= knowledge]
        decision = visible[-1].decision if visible else "pending"
        start = instant(record.effective_from) if record.effective_from is not None else None
        end = instant(record.effective_until) if record.effective_until is not None else None
        if (start is not None and effective < start) or (end is not None and effective >= end):
            timing = "outside_interval"
        elif start is None or end is None:
            timing = "unknown_interval"
        else:
            timing = "within_interval"
        grouped.setdefault(record.key, []).append({
            "evidence_id": record.evidence_id, "decision": decision, "timing": timing,
            "polarity": record.polarity, "url": record.url, "label": record.label,
            "public_at": record.public_at, "known_at": record.known_at,
            "review_event_id": visible[-1].event_id if visible else None,
            "review_known_at": visible[-1].known_at if visible else None,
            "reviewer": visible[-1].reviewer if visible else None,
            "review_note": visible[-1].note if visible else None,
        })
    result = {}
    for key, rows in grouped.items():
        active = {row["polarity"] for row in rows if row["decision"] == "confirmed"
                  and row["timing"] == "within_interval"}
        if active == {"supports", "contradicts"}:
            status = "conflicting"
        elif active == {"supports"}:
            status = "confirmed"
        elif active == {"contradicts"}:
            status = "contradicted"
        else:
            status = "not_established"
        result[key] = {"status": status, "evidence": sorted(rows, key=lambda row: row["evidence_id"])}
    return result


def from_disclosed_edge(row, *, public_at, local_receipt_at, local_review_receipt_at):
    """Adapt an existing v1 reviewed DB row with independently verified times.

    Neither observed_at nor import time is silently substituted for SEC
    acceptance/publication or original local receipt. A missing review time
    cannot be reconstructed. Generic v1 weights are intentionally excluded.
    """
    item = Evidence(row["edge_id"], row["source_node"], row["target_node"],
                    row["kind"], row["evidence_url"], row["evidence_label"],
                    public_at, local_receipt_at, row["valid_from"], row["valid_until"])
    reviewed_at = instant(row["reviewed_at"])
    if reviewed_at < instant(public_at) or reviewed_at > instant(local_review_receipt_at):
        raise ValueError("invalid_review_receipt_time")
    event = Review(item.evidence_id + ":v1-review", item.evidence_id,
                   local_review_receipt_at, "confirmed", row["reviewer"], row["review_note"])
    if instant(event.known_at) < instant(item.known_at):
        raise ValueError("review_without_prior_evidence")
    return item, event


def observed_coverage(graph, *, company, selected_documents, reviewed_documents):
    """Document coverage and distinct confirmed edges; no expected-edge count.

    Document IDs must refer to a fixed issuer/period/source search scope.
    'no_relationship_disclosed' requires a separately attested complete review
    of that scope; this helper reports only counts, never that conclusion.
    """
    selected, reviewed = set(selected_documents), set(reviewed_documents)
    if not reviewed <= selected:
        raise ValueError("reviewed_outside_scope")
    keys = [key for key, value in graph.items()
            if company in key[:2] and value["status"] == "confirmed"]
    peers = {target if source == company else source for source, target, _ in keys}
    return {"selected_documents": len(selected), "reviewed_documents": len(reviewed),
            "document_coverage": len(reviewed) / len(selected) if selected else None,
            "observed_typed_edges": len(keys), "observed_counterparties": len(peers),
            "edges_per_reviewed_document": len(keys) / len(reviewed) if reviewed else None,
            "expected_edges": None}


def evaluate_candidates(passages):
    """Exact directed-edge metrics over issuer-disjoint dev/held-out passages.

    Each passage has issuer, passage_id, split, expected (reviewed edge keys),
    and predicted (edge keys or None for abstention). Empty prediction is
    an explicit negative, not abstention. No truth labels are generated here.
    """
    rows = list(passages)
    seen = set()
    issuers = {"dev": set(), "heldout": set()}
    for row in rows:
        required(row["issuer"], row["passage_id"])
        if row["passage_id"] in seen or row["split"] not in issuers:
            raise ValueError("invalid_benchmark_partition")
        seen.add(row["passage_id"])
        issuers[row["split"]].add(row["issuer"])
    if issuers["dev"] & issuers["heldout"]:
        raise ValueError("issuer_split_leakage")
    result = {}
    for split in issuers:
        tp = fp = fn = abstained = count = 0
        for row in rows:
            if row["split"] != split:
                continue
            count += 1
            expected = {edge_key(*key) for key in row["expected"]}
            raw = row["predicted"]
            abstained += raw is None
            predicted = set() if raw is None else {edge_key(*key) for key in raw}
            tp += len(expected & predicted)
            fp += len(predicted - expected)
            fn += len(expected - predicted)
        precision = tp / (tp + fp) if tp + fp else None
        result[split] = {"passages": count, "tp": tp, "fp": fp, "fn": fn,
                         "precision": precision, "recall": tp / (tp + fn) if tp + fn else None,
                         "abstention": abstained / count if count else None,
                         "coverage": (count - abstained) / count if count else None}
    return result


def search_status(*, selected_documents, reviewed_documents, candidate_states,
                  complete_review_attested=False):
    """Status of a bounded reviewed search, not a claim of relationship absence."""
    selected, reviewed = set(selected_documents), set(reviewed_documents)
    if not reviewed <= selected:
        raise ValueError("reviewed_outside_scope")
    states = set(candidate_states)
    if not states <= {"confirmed", "rejected", "pending", "revoked", "conflicting"}:
        raise ValueError("invalid_candidate_status")
    if complete_review_attested is not True or not selected or reviewed != selected:
        return "searched_partial" if reviewed else "unsearched"
    if "conflicting" in states:
        return "conflicting"
    if "pending" in states:
        return "pending"
    if "confirmed" in states:
        return "confirmed"
    if states:
        return "reviewed_candidates_not_confirmed"
    return "no_relationship_disclosed"


def supply_reachability(graph, *, focal, direction="upstream", max_depth=3, max_steps=10000):
    """Bounded path exploration; reachability is not quantified economic exposure.

    Supply and contract manufacturing share a reachability link, but the
    original typed edges remain in the evidence projection. Do not propagate
    ownership or competition as supply. No path weights or sums are calculated.
    """
    required(focal)
    if direction not in ("upstream", "downstream"):
        raise ValueError("invalid_direction")
    if type(max_depth) is not int or not 1 <= max_depth <= 8:
        raise ValueError("invalid_depth")
    if type(max_steps) is not int or not 1 <= max_steps <= 100000:
        raise ValueError("invalid_step_budget")
    adjacent = {}
    for (source, target, kind), value in graph.items():
        if kind not in ("supplies", "manufactures_for") or value["status"] != "confirmed":
            continue
        start, end = (target, source) if direction == "upstream" else (source, target)
        adjacent.setdefault(start, set()).add(end)
    paths, cycles, reached, links = [], [], set(), set()
    steps = 0
    truncated = False

    def visit(path):
        nonlocal steps, truncated
        if len(path) - 1 == max_depth:
            return
        for node in sorted(adjacent.get(path[-1], ())):
            if steps == max_steps:
                truncated = True
                return
            steps += 1
            next_path = path + (node,)
            if node in path:
                cycles.append(next_path)
                continue
            links.add((path[-1], node))
            reached.add(node)
            paths.append(next_path)
            visit(next_path)
            if truncated:
                return

    visit((focal,))
    return {"entities": sorted(reached), "traversal_links": sorted(links),
            "paths": paths, "cycles": cycles, "steps": steps,
            "truncated": truncated, "max_depth": max_depth,
            "aggregate_exposure": None}
