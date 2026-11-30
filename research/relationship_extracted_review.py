"""Opt-in, metadata-only extraction-to-review handoff.

No writes during queue preparation. This does not authenticate operator inputs
or prove rights, aliases, context or provenance. Use only private files.
"""
import re
from urllib.parse import urlsplit
from .relationship_candidate_extraction import RULE_VERSION, prediction
from .relationship_review_bridge import apply, digest, inspect, _resolve
from .relationship_evidence import edge_key, instant, required

PREFIX="extracted-v2:"


def _node(db,node_id):
    row=db.execute("SELECT kind,entity_id,party_id,name FROM disclosed_graph_nodes WHERE node_id=?",
                   (node_id,)).fetchone()
    if row is None:
        raise ValueError("existing_reviewed_node_required")
    kind,entity,party,name=row
    if kind=="issuer":
        ids=db.execute("SELECT cik FROM entity_issuer_links WHERE entity_id=?",(entity,)).fetchall()
        if len(ids)!=1:
            raise ValueError("existing_reviewed_node_required")
        node=dict(kind="issuer",cik=ids[0][0],name=name)
    elif kind=="legal_entity":
        p=db.execute("SELECT legal_name,jurisdiction,identity_evidence_url FROM disclosed_legal_parties WHERE party_id=?",
                     (party,)).fetchone()
        if not p:
            raise ValueError("existing_reviewed_node_required")
        node=dict(kind="legal_entity",legal_name=p[0],jurisdiction=p[1] or "",identity_evidence_url=p[2])
    else:
        raise ValueError("existing_reviewed_node_required")
    if _resolve(db,node)!=node_id:
        raise ValueError("existing_reviewed_node_required")
    return node


def prepare_queue(db, results):
    """Convert exact pending extractor results to existing browser candidates.

    Publication time is a display hint in the legacy observed_at field only;
    strict local receipt is still assigned by the private bridge. The digest
    binds all candidate metadata including identity references.
    """
    if not isinstance(results,list) or not 1<=len(results)<=1000:
        raise ValueError("invalid_result_count")
    rows=[]; seen=set()
    for result in results:
        if result.get("rule_version")!=RULE_VERSION:
            raise ValueError("unsupported_rule_version")
        if prediction(result) is None:
            if result.get("candidates"):
                raise ValueError("invalid_abstention")
            continue
        if len(result["candidates"])!=1:
            raise ValueError("invalid_candidate_count")
        c=result["candidates"][0]
        fields={"source_url","source_locator","public_at","issuer","rights_reference"}
        if any(c[k]!=result[k] for k in fields):
            raise ValueError("candidate_metadata_mismatch")
        if c["review_status"]!="pending" or any(c[k] is not None for k in ("effective_from","effective_until","weight")):
            raise ValueError("candidate_not_pending")
        a,b,kind=edge_key(c["source_node"],c["target_node"],c["kind"])
        if (a,b)!=(c["source_node"],c["target_node"]) or c["issuer"] not in (a,b):
            raise ValueError("invalid_candidate_direction")
        refs=c["identity_review_references"]
        if set(refs)!={a,b} or any(not isinstance(v,list) or not v for v in refs.values()):
            raise ValueError("missing_identity_provenance")
        for v in refs.values():
            required(*v)
        source,target=_node(db,a),_node(db,b)
        issuer=source if c["issuer"]==a else target
        path=urlsplit(c["source_url"])
        match=re.fullmatch(r"/Archives/edgar/data/([0-9]{1,10})/[0-9]{18}/[A-Za-z0-9_.-]+\.(?:htm|html|txt)",path.path)
        if (path.scheme!="https" or path.netloc!="www.sec.gov" or path.query or path.fragment or
                not match or issuer["kind"]!="issuer" or match.group(1).zfill(10)!=issuer["cik"]):
            raise ValueError("filing_issuer_mismatch")
        # Verify the extractor's own deterministic candidate ID.
        from hashlib import sha256
        import json
        identity=[RULE_VERSION,c["source_url"],c["source_locator"],instant(c["public_at"]).isoformat(),
                  c["issuer"],(a,b,kind),c["rule"]]
        if sha256(json.dumps(identity,separators=(",",":"),ensure_ascii=True).encode()).hexdigest()!=c["candidate_id"]:
            raise ValueError("candidate_id_mismatch")
        fingerprint=digest(c)
        row=dict(candidate_id=PREFIX+fingerprint,source=source,target=target,kind=kind,
                 evidence_url=c["source_url"],
                 evidence_label="Pending extraction; locator: "+c["source_locator"]+
                     "; rule: "+c["rule"]+"; metadata digest: "+fingerprint,
                 observed_at=c["public_at"],valid_from=None,valid_until=None,weight=None)
        if row["candidate_id"] in seen:
            continue
        seen.add(row["candidate_id"]); rows.append(row)
    return {"format":"yelsky-disclosed-relationships-v1","candidates":rows}


def apply_reviewed_queue(db, results, packet, approval):
    """Verify the exact generated candidate before invoking the existing strict import.

    Reconstruct from the retained permitted metadata; no automatic approval.
    Dates/weights cannot be invented in this workflow; later separately reviewed
    evidence may establish an effective interval.
    """
    inspect(packet)
    queue=prepare_queue(db,results)
    rows={row["candidate_id"]:row for row in queue["candidates"]}
    for event in packet["events"]:
        row=rows.get(event["candidate_id"])
        if row is None or any(event[k]!=value for k,value in row.items()):
            raise ValueError("handoff_not_bound_to_extracted_candidate")
        a=approval["events"][event["event_id"]]
        matching=[c for result in results for c in result["candidates"] if PREFIX+digest(c)==event["candidate_id"]]
        if not matching or a["rights_reference"]!=matching[0]["rights_reference"] or instant(a["public_at"])!=instant(row["observed_at"]) or a["polarity"]!="supports":
            raise ValueError("extraction_approval_mismatch")
    return apply(db,packet,approval,_verified_extracted_ids={e['candidate_id'] for e in packet['events']})
