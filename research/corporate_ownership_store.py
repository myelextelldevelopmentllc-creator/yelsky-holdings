"""Private opt-in typed ownership history; never populates generic owns edges.

Existing disclosed nodes only. Operator must verify identities, permissions,
classification and dates. The local process assigns receipt timestamps.
"""
from dataclasses import asdict
import json
from .corporate_ownership import OwnershipClaim, CorporateEvent, project, event_history
from .relationship_evidence import Evidence, Review, instant, required
from .relationship_evidence_store import _atomic, _now, _utc


def _json(value):
    return json.dumps(value,sort_keys=True,separators=(",",":"),ensure_ascii=True,default=str)


def _decode(kind,payload):
    data=json.loads(payload)
    data["evidence"]=Evidence(**data["evidence"])
    if kind=="claim":
        return OwnershipClaim(**data)
    if kind=="event":
        return CorporateEvent(**data)
    raise ValueError("invalid_typed_record")


def migrate(db):
    with _atomic(db):
        db.execute("SELECT node_id FROM disclosed_graph_nodes LIMIT 0")
        db.execute("""CREATE TABLE IF NOT EXISTS corporate_typed_records (
            evidence_id TEXT PRIMARY KEY, review_id TEXT NOT NULL UNIQUE,
            record_type TEXT NOT NULL CHECK(record_type IN ('claim','event')),
            source_node TEXT NOT NULL REFERENCES disclosed_graph_nodes(node_id),
            target_node TEXT NOT NULL REFERENCES disclosed_graph_nodes(node_id),
            known_at TEXT NOT NULL, payload TEXT NOT NULL, CHECK(source_node<>target_node))""")
        db.execute("""CREATE TABLE IF NOT EXISTS corporate_typed_reviews (
            event_id TEXT PRIMARY KEY, review_id TEXT NOT NULL REFERENCES corporate_typed_records(review_id),
            known_at TEXT NOT NULL, payload TEXT NOT NULL, UNIQUE(review_id,known_at))""")
        for table,key in (("corporate_typed_records","evidence_id"),("corporate_typed_reviews","event_id")):
            for action in ("UPDATE","DELETE"):
                db.execute(f"""CREATE TRIGGER IF NOT EXISTS {table}_no_{action.lower()}
                    BEFORE {action} ON {table} BEGIN SELECT RAISE(ABORT,'append_only_typed_history'); END""")
            extra=("review_id=NEW.review_id" if table=="corporate_typed_records"
                   else "(review_id=NEW.review_id AND known_at=NEW.known_at)")
            db.execute(f"""CREATE TRIGGER IF NOT EXISTS {table}_no_replace BEFORE INSERT ON {table}
                WHEN EXISTS(SELECT 1 FROM {table} WHERE {key}=NEW.{key} OR {extra})
                BEGIN SELECT RAISE(ABORT,'append_only_typed_history'); END""")


def append_record(db,*,evidence_id,source,target,url,label,public_at,
                  identity_review_reference,rights_reference,scope=None,basis=None,
                  percent=None,as_of_date=None,effective_from=None,effective_until=None,
                  polarity="supports",event_type=None,event_date=None):
    """Append metadata; caller cannot choose local receipt time.

    Exact retry preserves the first receipt and fingerprint. No automatic
    reuse of generic ownership reviews or automatic node creation.
    """
    if (scope is None)==(event_type is None):
        raise ValueError("exactly_one_typed_classification_required")
    if event_type is None and event_date is not None:
        raise ValueError("event_date_requires_event")
    if event_type is not None and any(v is not None for v in (basis,percent,as_of_date,effective_from,effective_until)):
        raise ValueError("event_not_ownership_interval")
    with _atomic(db):
        old=db.execute("SELECT record_type,payload FROM corporate_typed_records WHERE evidence_id=?",(evidence_id,)).fetchone()
        known=_decode(old[0],old[1]).evidence.known_at if old else _now()
        evidence=Evidence(evidence_id,source,target,"owns",url,label,_utc(public_at),known,
            _utc(effective_from) if effective_from is not None else None,
            _utc(effective_until) if effective_until is not None else None,polarity)
        if event_type is not None:
            kind="event"
            record=CorporateEvent(evidence,event_type,event_date,identity_review_reference,rights_reference)
        else:
            kind="claim"
            record=OwnershipClaim(evidence,scope,identity_review_reference,rights_reference,basis,percent,as_of_date)
        payload=_json(asdict(record))
        # Restore canonical representation before hashing, including Decimal.
        record=_decode(kind,payload)
        if old:
            if tuple(old)!=(kind,payload):
                raise ValueError("conflicting_immutable_id")
            return record
        if db.execute("SELECT COUNT(*) FROM disclosed_graph_nodes WHERE node_id IN (?,?)",(source,target)).fetchone()[0]!=2:
            raise ValueError("existing_disclosed_nodes_required")
        db.execute("INSERT INTO corporate_typed_records VALUES (?,?,?,?,?,?,?)",
            (evidence_id,record.review_id,kind,source,target,known,payload))
        return record


def append_review(db,*,event_id,review_id,decision,reviewer,note):
    with _atomic(db):
        record=db.execute("SELECT known_at FROM corporate_typed_records WHERE review_id=?",(review_id,)).fetchone()
        if record is None:
            raise ValueError("review_without_typed_evidence")
        old=db.execute("SELECT payload FROM corporate_typed_reviews WHERE event_id=?",(event_id,)).fetchone()
        event=Review(event_id,review_id,Review(**json.loads(old[0])).known_at if old else _now(),decision,reviewer,note)
        payload=_json(asdict(event))
        if old:
            if old[0]!=payload:
                raise ValueError("conflicting_immutable_id")
            return event
        prior=db.execute("SELECT known_at,payload FROM corporate_typed_reviews WHERE review_id=? ORDER BY known_at DESC LIMIT 1",
                         (review_id,)).fetchone()
        if instant(event.known_at)<instant(record[0]) or (prior and instant(event.known_at)<=instant(prior[0])):
            raise ValueError("nonmonotonic_review_receipt")
        if decision=="revoked" and (not prior or json.loads(prior[1])["decision"]!="confirmed"):
            raise ValueError("revocation_requires_confirmation")
        db.execute("INSERT INTO corporate_typed_reviews VALUES (?,?,?,?)",(event_id,review_id,event.known_at,payload))
        return event


def _load(db,kind,knowledge_cutoff):
    cutoff=_utc(knowledge_cutoff)
    records=[]
    for review_id,payload in db.execute("SELECT review_id,payload FROM corporate_typed_records WHERE record_type=? AND known_at<=?",(kind,cutoff)):
        item=_decode(kind,payload)
        if item.review_id!=review_id:
            raise ValueError("typed_fingerprint_mismatch")
        records.append(item)
    reviews=[Review(**json.loads(row[0])) for row in db.execute(
        "SELECT r.payload FROM corporate_typed_reviews r JOIN corporate_typed_records e ON e.review_id=r.review_id "
        "WHERE e.record_type=? AND e.known_at<=? AND r.known_at<=?",(kind,cutoff,cutoff))]
    return records,reviews


def historical_claims(db,*,public_cutoff,knowledge_cutoff,effective_at,observation_date=None):
    with _atomic(db):
        claims,reviews=_load(db,"claim",knowledge_cutoff)
        return project(claims,reviews,public_cutoff=public_cutoff,knowledge_cutoff=knowledge_cutoff,
                       effective_at=effective_at,observation_date=observation_date)


def historical_events(db,*,public_cutoff,knowledge_cutoff,through_date):
    with _atomic(db):
        events,reviews=_load(db,"event",knowledge_cutoff)
        return event_history(events,reviews,public_cutoff=public_cutoff,knowledge_cutoff=knowledge_cutoff,
                             through_date=through_date)
