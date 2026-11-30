"""Opt-in local bridge from untrusted browser review handoffs to strict evidence.

The operator approval is a separate trusted local input, not authentication.
No automatic node creation, legacy backfill, or browser-to-database writes.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from datetime import datetime, timezone

from .relationship_evidence import instant, required, edge_key
from .relationship_evidence_store import append_evidence, append_review, migrate, _atomic

FORMAT = "yelsky-relationship-review-handoff-v2"
FIELDS = {"event_id", "candidate_id", "source", "target", "kind", "evidence_url",
          "evidence_label", "observed_at", "valid_from", "valid_until", "weight",
          "decision", "reviewer", "note", "reviewed_at"}


def digest(value):
    return sha256(json.dumps(value, ensure_ascii=True, sort_keys=True,
                             separators=(",", ":"), allow_nan=False).encode()).hexdigest()


def _text(value, limit):
    required(value)
    if len(value) > limit:
        raise ValueError("handoff_text_limit")


def _node(node):
    if not isinstance(node, dict):
        raise ValueError("invalid_node")
    if node.get("kind") == "issuer":
        if set(node) != {"kind", "cik", "name"} or not isinstance(node["cik"], str) or len(node["cik"]) != 10 or not node["cik"].isascii() or not node["cik"].isdigit():
            raise ValueError("invalid_issuer")
        _text(node["name"], 300)
    elif node.get("kind") == "legal_entity":
        if set(node) != {"kind", "legal_name", "jurisdiction", "identity_evidence_url"}:
            raise ValueError("invalid_legal_party")
        _text(node["legal_name"], 300)
        _text(node["identity_evidence_url"], 2048)
        if not isinstance(node["jurisdiction"], str) or len(node["jurisdiction"]) > 40:
            raise ValueError("invalid_jurisdiction")
    else:
        raise ValueError("invalid_node")


def inspect(packet):
    if not isinstance(packet, dict) or set(packet) != {"format", "events"} or packet["format"] != FORMAT:
        raise ValueError("invalid_handoff")
    events = packet["events"]
    if not isinstance(events, list) or not 1 <= len(events) <= 1000:
        raise ValueError("invalid_event_count")
    if len(json.dumps(packet, ensure_ascii=False, allow_nan=False).encode()) > 1_000_000:
        raise ValueError("handoff_size_limit")
    ids = set()
    for e in events:
        if not isinstance(e, dict) or set(e) != FIELDS:
            raise ValueError("invalid_event_fields")
        for field, limit in (("event_id",128),("candidate_id",256),("reviewer",120),("note",2000),
                             ("evidence_label",1000),("evidence_url",2048)):
            _text(e[field],limit)
        if e["event_id"] in ids:
            raise ValueError("duplicate_event_id")
        ids.add(e["event_id"])
        _node(e["source"]); _node(e["target"])
        edge_key("source", "target", e["kind"])
        if e["decision"] not in ("confirmed","rejected","revoked"):
            raise ValueError("invalid_decision")
        instant(e["observed_at"]); instant(e["reviewed_at"])
        for field in ("valid_from","valid_until"):
            if e[field] is not None:
                instant(e[field])
        if e["weight"] is not None and (type(e["weight"]) not in (int,float) or not 0 <= e["weight"] <= 1):
            raise ValueError("invalid_legacy_weight")
    return {"packet_sha256":digest(packet), "event_count":len(events),
            "event_ids":[e["event_id"] for e in events]}


def _resolve(db, node):
    if node["kind"] == "issuer":
        rows = db.execute("SELECT n.node_id FROM disclosed_graph_nodes n "
                          "JOIN entity_issuer_links l ON l.entity_id=n.entity_id "
                          "WHERE n.kind='issuer' AND l.cik=?", (node["cik"],)).fetchall()
    else:
        # Exact evidence-scoped legal party identity; do not merge names.
        candidates = db.execute("SELECT n.node_id,p.legal_name,p.jurisdiction "
            "FROM disclosed_graph_nodes n JOIN disclosed_legal_parties p ON p.party_id=n.party_id "
            "WHERE n.kind='legal_entity' AND p.identity_evidence_url=?",
            (node["identity_evidence_url"],)).fetchall()
        name = " ".join(node["legal_name"].split()).casefold()
        jurisdiction = node["jurisdiction"].strip().upper()
        rows = [r for r in candidates if " ".join(r[1].split()).casefold()==name
                and (r[2] or "").strip().upper()==jurisdiction]
    if len(rows) != 1:
        raise ValueError("existing_reviewed_node_required")
    return rows[0][0]


def apply(db, packet, approval, *, _verified_extracted_ids=()):
    """Atomic local import; approval must explicitly bind every exact event.

    Browser time is an untrusted ordering diagnostic, never local knowledge
    time. An independent operator checks each source, publication, rights,
    direction, identity and event order before approving this exact packet.
    """
    info = inspect(packet)
    extracted={e["candidate_id"] for e in packet["events"] if e["candidate_id"].startswith("extracted-v2:")}
    if extracted != set(_verified_extracted_ids):
        raise ValueError("extracted_candidate_requires_private_adapter")
    if not isinstance(approval, dict) or set(approval) != {"packet_sha256","operator","events"} or approval["packet_sha256"] != info["packet_sha256"]:
        raise ValueError("approval_digest_mismatch")
    _text(approval["operator"],120)
    approvals = approval["events"]
    if not isinstance(approvals, dict) or set(approvals) != set(info["event_ids"]):
        raise ValueError("explicit_event_approval_required")
    with _atomic(db):
        migrate(db)
        db.execute("""CREATE TABLE IF NOT EXISTS relationship_handoff_audit (
            event_id TEXT PRIMARY KEY, event_hash TEXT NOT NULL, evidence_id TEXT NOT NULL,
            browser_time TEXT NOT NULL, approval_hash TEXT NOT NULL,
            operator TEXT NOT NULL, FOREIGN KEY(event_id) REFERENCES relationship_review_events(event_id))""")
        for operation in ("UPDATE","DELETE"):
            db.execute(f"""CREATE TRIGGER IF NOT EXISTS relationship_handoff_no_{operation.lower()}
                BEFORE {operation} ON relationship_handoff_audit BEGIN
                SELECT RAISE(ABORT,'append_only_handoff_audit'); END""")
        db.execute("""CREATE TRIGGER IF NOT EXISTS relationship_handoff_no_replace
            BEFORE INSERT ON relationship_handoff_audit
            WHEN EXISTS(SELECT 1 FROM relationship_handoff_audit WHERE event_id=NEW.event_id)
            BEGIN SELECT RAISE(ABORT,'append_only_handoff_audit'); END""")
        imported = replayed = 0
        for event in packet["events"]:
            a = approvals[event["event_id"]]
            if not isinstance(a, dict) or set(a) != {"public_at","rights_reference","source_node","target_node","polarity","approval_note"}:
                raise ValueError("invalid_event_approval")
            for f in ("rights_reference","approval_note","source_node","target_node"):
                _text(a[f],1000)
            public = instant(a["public_at"])
            client = instant(event["reviewed_at"])
            if client < public or client > datetime.now(timezone.utc):
                raise ValueError("browser_review_time_invalid")
            source,target = _resolve(db,event["source"]),_resolve(db,event["target"])
            if (source,target) != (a["source_node"],a["target_node"]):
                raise ValueError("approved_identity_mismatch")
            # Bind the strict claim to the exact reviewed evidence, including
            # legacy weight/observed metadata, without treating weight as share.
            claim = [source,target,event["kind"],event["evidence_url"],event["evidence_label"],
                     event["observed_at"],event["valid_from"],event["valid_until"],event["weight"],
                     public.isoformat(),a["polarity"]]
            evidence_id = "handoff:" + digest(claim)
            event_id = "browser:" + event["event_id"]
            fingerprint = digest(event)
            approval_hash = digest([approval["operator"],a])
            old = db.execute("SELECT event_hash,approval_hash FROM relationship_handoff_audit WHERE event_id=?",
                             (event_id,)).fetchone()
            if old:
                if tuple(old) != (fingerprint,approval_hash):
                    raise ValueError("changed_handoff_event")
                replayed += 1
                continue
            normalized = client.isoformat(timespec="microseconds")
            prior = db.execute("SELECT MAX(browser_time) FROM relationship_handoff_audit WHERE evidence_id=?",
                               (evidence_id,)).fetchone()[0]
            if prior and normalized <= prior:
                raise ValueError("stale_or_ambiguous_browser_review")
            record = append_evidence(db,evidence_id=evidence_id,source=source,target=target,
                kind=event["kind"],url=event["evidence_url"],label=event["evidence_label"],
                public_at=a["public_at"],rights_reference=a["rights_reference"],
                effective_from=event["valid_from"],effective_until=event["valid_until"],polarity=a["polarity"])
            append_review(db,event_id=event_id,evidence_id=record.evidence_id,
                          decision=event["decision"],reviewer=approval["operator"],
                          note="Browser reviewer: "+event["reviewer"]+"; "+event["note"]+
                               "; operator approval: "+a["approval_note"])
            db.execute("INSERT INTO relationship_handoff_audit VALUES (?,?,?,?,?,?)",
                       (event_id,fingerprint,evidence_id,normalized,approval_hash,approval["operator"]))
            imported += 1
        return {"imported":imported,"replayed":replayed}


def _load(path):
    with Path(path).open("rb") as f:
        data=f.read(1_000_001)
    if len(data)>1_000_000:
        raise ValueError("file_size_limit")
    return json.loads(data)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("packet")
    p.add_argument("--approval")
    p.add_argument("--db")
    args=p.parse_args()
    packet=_load(args.packet)
    if bool(args.approval)!=bool(args.db):
        p.error("provide both --approval and --db, or neither for preview")
    if not args.approval:
        print(json.dumps(inspect(packet),indent=2)); return
    from .database import connect
    db=connect(Path(args.db))
    try:
        print(json.dumps(apply(db,packet,_load(args.approval)),indent=2))
    finally:
        db.close()


if __name__=="__main__":
    main()
