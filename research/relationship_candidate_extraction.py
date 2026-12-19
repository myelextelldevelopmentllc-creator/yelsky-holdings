"""Conservative local-only corporate relationship candidate extraction.

No network, persistence, entity creation, production registration, or raw
passage in the returned record. A trusted operator supplies permitted complete
sentences and independently reviewed aliases; the operator remains responsible
for source scope, contextual qualification, and exact public availability.
"""
from hashlib import sha256
from datetime import datetime, timezone
import json
import re
from urllib.parse import urlsplit

from .relationship_evidence import edge_key, instant, required

RULE_VERSION = "explicit-sentence-v2"
RULES = (
    ("supplier_to_customer", " is a supplier of ", "supplies", False),
    ("supplier_to_customer_to", " is a supplier to ", "supplies", False),
    ("customer_of_supplier", " is a customer of ", "supplies", True),
    ("supplies_named_party", " supplies ", "supplies", False),
    ("manufactures_for", " manufactures products for ", "manufactures_for", False),
    ("explicit_ownership", " owns ", "owns", False),
    ("explicit_competition", " competes with ", "competes_with", False),
)
GENERIC = {"we","our","us","they","their","it","its","the company","company",
           "a customer","customer","a supplier","supplier","our company",
           "the issuer","one customer","one supplier","a third party"}
QUALIFIER = re.compile(r"\b(?:not|never|no longer|may|might|could|would|will|plans? to|expects? to|"
                       r"intends? to|formerly|previously|potential|proposed|allegedly|subject to|"
                       r"if|unless|terminated|discontinued|seeks? to)\b", re.I)


def _norm(text):
    return " ".join(text.split()).casefold()


def _bounded(value, maximum):
    required(value)
    if len(value) > maximum or any(ord(c)<32 for c in value):
        raise ValueError("invalid_metadata_text")


def _source(metadata, permission, public_cutoff):
    fields={"passage_id","issuer","url","locator","public_at"}
    if not isinstance(metadata,dict) or set(metadata)!=fields:
        raise ValueError("invalid_passage_metadata")
    for key in fields:
        _bounded(metadata[key],2048 if key=="url" else 300)
    if any(c.isspace() or ord(c)<32 or ord(c)==127 for c in metadata["url"]):
        raise ValueError("invalid_metadata_text")
    url=urlsplit(metadata["url"])
    # Production provider controls are separate. Accept only exact EDGAR
    # archive document URLs for this SEC-specific pilot, never external links.
    if (url.scheme!="https" or url.netloc!="www.sec.gov" or url.query or url.fragment
            or not re.fullmatch(r"/Archives/edgar/data/[0-9]{1,10}/[0-9]{18}/[A-Za-z0-9_.-]+\.(?:htm|html|txt)",url.path)):
        raise ValueError("sec_archive_document_required")
    public=instant(metadata["public_at"])
    if public > datetime.now(timezone.utc) or (public_cutoff is not None and public > instant(public_cutoff)):
        raise ValueError("publication_outside_cutoff")
    if (not isinstance(permission,dict) or set(permission)!={"url","locator","rights_reference",
            "local_analysis_permitted","derived_metadata_permitted","complete_context_reviewed"}
            or permission["url"]!=metadata["url"] or permission["locator"]!=metadata["locator"]
            or any(permission[k] is not True for k in ("local_analysis_permitted",
                "derived_metadata_permitted","complete_context_reviewed"))):
        raise ValueError("explicit_passage_permission_required")
    _bounded(permission["rights_reference"],500)


def _aliases(rows):
    if not isinstance(rows,list) or len(rows)>500:
        raise ValueError("invalid_aliases")
    resolved={}
    for row in rows:
        if not isinstance(row,dict) or set(row)!={"alias","node_id","review_reference"}:
            raise ValueError("invalid_reviewed_alias")
        for k in row:
            _bounded(row[k],300)
        name=_norm(row["alias"])
        if name in GENERIC or not any(c.isalpha() for c in name):
            raise ValueError("generic_alias_not_allowed")
        resolved.setdefault(name,{}).setdefault(row["node_id"],set()).add(row["review_reference"])
    return resolved


def extract(sentence, *, metadata, permission, aliases, public_cutoff=None):
    """Return zero or one pending candidate, or an explicit abstention.

    No substring matching, fuzzy identity, pronoun resolution, or implicit
    ownership. A disclosed subsidiary is not necessarily an ownership share.
    No period, weight, or confidence score is inferred from a sentence.
    """
    _source(metadata,permission,public_cutoff)
    lookup=_aliases(aliases)
    if not isinstance(sentence,str) or len(sentence)>4000:
        raise ValueError("invalid_passage_size")
    result={"passage_id":metadata["passage_id"],"rule_version":RULE_VERSION,
            "status":"abstained","reason":"unsupported_or_ambiguous_sentence","candidates":[],
            "source_url":metadata["url"],"source_locator":metadata["locator"],
            "public_at":instant(metadata["public_at"]).isoformat(),"issuer":metadata["issuer"],
            "rights_reference":permission["rights_reference"]}
    if not sentence.strip() or "\n" in sentence or "\r" in sentence or QUALIFIER.search(sentence):
        result["reason"]="qualified_or_incomplete_sentence"
        return result
    normalized=_norm(sentence)
    variants={normalized}
    if normalized.endswith("."):
        variants.add(normalized[:-1].rstrip())
    matches=set()
    unresolved=False
    ambiguous=False
    provenance={}
    for text in variants:
        for rule, connector, kind, reverse in RULES:
            if text.count(connector)!=1:
                continue
            left,right=text.split(connector,1)
            first,second=lookup.get(left,{}),lookup.get(right,{})
            if first and second and (len(first)>1 or len(second)>1):
                ambiguous=True
            if len(first)!=1 or len(second)!=1:
                unresolved=True
                continue
            a,b=next(iter(first)),next(iter(second))
            if a==b or metadata["issuer"] not in (a,b):
                # A fully resolved but invalid alternate parse cannot be
                # ignored merely because another punctuation variant works.
                ambiguous=True
                unresolved=True
                continue
            if reverse:
                a,b=b,a
            match=(edge_key(a,b,kind),rule)
            matches.add(match)
            refs=provenance.setdefault(match,{})
            for mapping in (first,second):
                for node,references in mapping.items():
                    refs.setdefault(node,set()).update(references)
    # Even two different rule hits on one input indicate unsupported ambiguity.
    if ambiguous or len(matches)!=1:
        if unresolved:
            result["reason"]="identity_or_scope_unresolved"
        return result
    key,rule=next(iter(matches))
    public_at=instant(metadata["public_at"]).astimezone(timezone.utc).isoformat()
    identity=[RULE_VERSION,metadata["url"],metadata["locator"],public_at,metadata["issuer"],key,rule]
    candidate_id=sha256(json.dumps(identity,separators=(",",":"),ensure_ascii=True).encode()).hexdigest()
    result.update(status="candidate_pending_review",reason=None,candidates=[{
        "candidate_id":candidate_id,"source_node":key[0],"target_node":key[1],"kind":key[2],
        "source_url":metadata["url"],"source_locator":metadata["locator"],
        "public_at":public_at,"issuer":metadata["issuer"],
        "rights_reference":permission["rights_reference"],"rule":rule,
        "identity_review_references":{node:sorted(refs) for node,refs in provenance[(key,rule)].items()},
        "effective_from":None,"effective_until":None,"weight":None,"review_status":"pending",
    }])
    return result


def prediction(result):
    """Exact edge-key prediction for the existing benchmark evaluator."""
    candidates=result["candidates"]
    if not isinstance(candidates,list):
        raise ValueError("invalid_candidate_count")
    if result["status"]=="abstained":
        if candidates:
            raise ValueError("invalid_abstention")
        return None
    if result["status"]!="candidate_pending_review" or len(candidates)!=1:
        raise ValueError("invalid_candidate_result")
    c=candidates[0]
    if c["review_status"]!="pending" or any(c[k] is not None for k in ("effective_from","effective_until","weight")):
        raise ValueError("candidate_not_pending")
    if any(c[k]!=result[k] for k in ("issuer","source_url","source_locator","public_at","rights_reference")):
        raise ValueError("candidate_metadata_mismatch")
    key=edge_key(c["source_node"],c["target_node"],c["kind"])
    if c["issuer"] not in key[:2]:
        raise ValueError("invalid_candidate_direction")
    return [list(key)]
