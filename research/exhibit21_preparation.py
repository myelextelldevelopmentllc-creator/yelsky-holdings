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
from .exhibit21_html import parse, row_fingerprint


def prepare(*,issuer_node,issuer_cik,url,public_at,as_of_date,rights_reference,
            permission,rows,document_bytes=None):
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
    base_fields={"url","rights_reference","local_analysis_permitted","derived_metadata_permitted","exhibit_scope_reviewed"}
    exact_fields=base_fields|{"document_sha256","table_index"}
    if (not isinstance(permission,dict) or set(permission) not in (base_fields,exact_fields)
            or permission["url"]!=url or permission["rights_reference"]!=rights_reference
            or any(permission[k] is not True for k in ("local_analysis_permitted","derived_metadata_permitted","exhibit_scope_reviewed"))):
        raise ValueError("explicit_exhibit_permission_required")
    exact=set(permission)==exact_fields
    if exact and (not isinstance(permission["document_sha256"],str)
            or not re.fullmatch(r"[0-9a-f]{64}",permission["document_sha256"])
            or type(permission["table_index"]) is not int or not 1<=permission["table_index"]<=100):
        raise ValueError("invalid_exact_exhibit_permission")
    if not isinstance(rows,list) or len(rows)>1000:
        raise ValueError("invalid_exhibit_rows")
    if exact:
        # Reparse the exact approved bytes at the final preparation boundary.
        # A self-consistent caller-generated hash is not evidence of a source row.
        parsed=parse(document_bytes,url=url,rights_reference=rights_reference,
                     table_index=permission["table_index"],permission=permission)
        original={row["locator"]:row for row in parsed["rows"]}
    else:
        if document_bytes is not None:
            raise ValueError("manual_mode_cannot_claim_document_bytes")
        original={}
    candidates=[]; pending=[]; by_node={}; locators=set()
    for row in rows:
        fields={"locator","node_id","identity_review_reference","jurisdiction"}
        if not isinstance(row,dict) or set(row)!=(fields|{"exact_binding","binding_sha256"} if exact else fields):
            raise ValueError("invalid_exhibit_row_provenance")
        if exact:
            binding=row["exact_binding"]
            if (not isinstance(binding,dict) or set(binding)!=fields|{"legal_name","source_url","rights_reference","document_sha256","table_index"}
                    or any(binding[k]!=row[k] for k in fields)
                    or binding["source_url"]!=url or binding["rights_reference"]!=rights_reference
                    or binding["document_sha256"]!=permission["document_sha256"]
                    or binding["table_index"]!=permission["table_index"]
                    or type(binding["table_index"]) is not int
                    or row["binding_sha256"]!=row_fingerprint(binding)):
                raise ValueError("exact_row_provenance_mismatch")
            required(binding["legal_name"],row["locator"])
            if len(binding["legal_name"])>500:
                raise ValueError("invalid_exact_legal_name")
            source_row=original.get(row["locator"])
            if (source_row is None or
                    (binding["legal_name"],binding["jurisdiction"])!=
                    (source_row["legal_name"],source_row["jurisdiction"])):
                raise ValueError("row_not_in_approved_document")
            if not re.fullmatch(r"table "+str(permission["table_index"])+r", row [0-9]+",row["locator"]):
                raise ValueError("exact_row_locator_mismatch")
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
            pending.append(dict(locator=row["locator"],status="pending_identity",
                                **({"binding_sha256":row["binding_sha256"]} if exact else {})))
            continue
        required(row["node_id"],row["identity_review_reference"])
        if row["node_id"]==issuer_node:
            raise ValueError("self_subsidiary")
        # Do not merge name-only or jurisdiction-only records. Same canonical
        # node with conflicting disclosed jurisdiction stays unresolved.
        by_node.setdefault(row["node_id"],[]).append(row)
    if exact and locators!=set(original):
        raise ValueError("incomplete_approved_table_rows")
    for node,group in sorted(by_node.items()):
        jurisdictions={r["jurisdiction"] for r in group}
        if len(jurisdictions)>1:
            pending.extend(dict(locator=r["locator"],status="conflicting_identity_metadata",
                                **({"binding_sha256":r["binding_sha256"]} if exact else {})) for r in group)
            continue
        record=dict(source_node=issuer_node,target_node=node,scope="subsidiary_listing",
            source_url=url,public_at=public.isoformat(),as_of_date=as_of_date,
            rights_reference=rights_reference,locators=sorted(r["locator"] for r in group),
            identity_review_references=sorted({r["identity_review_reference"] for r in group}),
            jurisdiction=group[0]["jurisdiction"],directness=None,percent=None,
            effective_from=None,effective_until=None,review_status="pending",
            provenance_mode="exact_document" if exact else "manual_structured_unverified_bytes")
        if exact:
            record.update(document_sha256=permission["document_sha256"],table_index=permission["table_index"],
                          row_bindings=sorted((dict(binding=dict(r["exact_binding"]),binding_sha256=r["binding_sha256"])
                                               for r in group),key=lambda b:b["binding"]["locator"]))
        record["candidate_id"]=sha256(json.dumps(record,sort_keys=True,separators=(",",":"),ensure_ascii=True).encode()).hexdigest()
        candidates.append(record)
    return dict(candidates=candidates,pending=sorted(pending,key=lambda r:r["locator"]),
                observed_candidate_count=len(candidates),complete_group=None,missing_subsidiaries=None,
                provenance_mode="exact_document" if exact else "manual_structured_unverified_bytes",
                document_sha256=permission["document_sha256"] if exact else None,
                table_index=permission["table_index"] if exact else None)
