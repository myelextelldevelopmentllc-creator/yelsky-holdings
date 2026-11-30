"""Offline Exhibit 21 structured row preparation, not an HTML parser.

Caller supplies separately rights-cleared table metadata and reviewed node
bindings. A listed subsidiary is a point observation, not a direct ownership,
voting share or complete corporate hierarchy. No network or database writes.
"""
from datetime import date,datetime,timezone
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit
from .relationship_evidence import instant, required


def prepare(*,issuer_node,issuer_cik,url,public_at,as_of_date,rights_reference,
            permission,rows):
    required(issuer_node,issuer_cik,url,rights_reference)
    if not re.fullmatch(r"[0-9]{10}",issuer_cik):
        raise ValueError("invalid_issuer_cik")
    p=urlsplit(url)
    m=re.fullmatch(r"/Archives/edgar/data/([0-9]{1,10})/[0-9]{18}/[A-Za-z0-9_.-]+\.(?:htm|html|txt)",p.path)
    if p.scheme!="https" or p.netloc!="www.sec.gov" or p.query or p.fragment or not m or m.group(1).zfill(10)!=issuer_cik:
        raise ValueError("filing_issuer_mismatch")
    public=instant(public_at)
    if public>datetime.now(timezone.utc):
        raise ValueError("future_publication")
    day=date.fromisoformat(as_of_date)
    if day.isoformat()!=as_of_date or day>public.date():
        raise ValueError("invalid_observation_date")
    if not isinstance(permission,dict) or set(permission)!={"url","rights_reference","local_analysis_permitted","derived_metadata_permitted","exhibit_scope_reviewed"} or permission["url"]!=url or permission["rights_reference"]!=rights_reference or any(permission[k] is not True for k in ("local_analysis_permitted","derived_metadata_permitted","exhibit_scope_reviewed")):
        raise ValueError("explicit_exhibit_permission_required")
    if not isinstance(rows,list) or len(rows)>1000:
        raise ValueError("invalid_exhibit_rows")
    candidates=[]; pending=[]; by_node={}; locators=set()
    for row in rows:
        if not isinstance(row,dict) or set(row)!={"locator","node_id","identity_review_reference","jurisdiction"}:
            raise ValueError("invalid_exhibit_row")
        required(row["locator"])
        if len(row["locator"])>300 or row["locator"] in locators:
            raise ValueError("duplicate_or_invalid_locator")
        locators.add(row["locator"])
        if row["jurisdiction"] is not None:
            required(row["jurisdiction"])
            if len(row["jurisdiction"])>100:
                raise ValueError("invalid_jurisdiction")
        if row["node_id"] is None:
            if row["identity_review_reference"] is not None:
                raise ValueError("unresolved_identity_not_reviewed")
            pending.append(dict(locator=row["locator"],status="pending_identity"))
            continue
        required(row["node_id"],row["identity_review_reference"])
        if row["node_id"]==issuer_node:
            raise ValueError("self_subsidiary")
        # Do not merge name-only or jurisdiction-only records. Same canonical
        # node with conflicting disclosed jurisdiction stays unresolved.
        by_node.setdefault(row["node_id"],[]).append(row)
    for node,group in sorted(by_node.items()):
        jurisdictions={r["jurisdiction"] for r in group}
        if len(jurisdictions)>1:
            pending.extend(dict(locator=r["locator"],status="conflicting_identity_metadata") for r in group)
            continue
        record=dict(source_node=issuer_node,target_node=node,scope="subsidiary_listing",
            source_url=url,public_at=public.isoformat(),as_of_date=as_of_date,
            rights_reference=rights_reference,locators=sorted(r["locator"] for r in group),
            identity_review_references=sorted({r["identity_review_reference"] for r in group}),
            jurisdiction=group[0]["jurisdiction"],directness=None,percent=None,
            effective_from=None,effective_until=None,review_status="pending")
        record["candidate_id"]=sha256(json.dumps(record,sort_keys=True,separators=(",",":"),ensure_ascii=True).encode()).hexdigest()
        candidates.append(record)
    return dict(candidates=candidates,pending=sorted(pending,key=lambda r:r["locator"]),
                observed_candidate_count=len(candidates),complete_group=None,missing_subsidiaries=None)
