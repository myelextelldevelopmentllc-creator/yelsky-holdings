"""Offline normalization of bounded public bibliographic metadata responses.

No provider requests, downloads, or rights grants. A query-to-feature assignment
is supplied by the operator and is a candidate relationship, not validation.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import re
from pathlib import Path
from research.knowledge_acquisition import private_path, bounded_read, registry_ids, check_url
from research.knowledge_extract import write_private

DOI = re.compile(r"10\.\d{4,9}/[-._;()/:A-Z0-9]+", re.I)
OPENALEX = re.compile(r"https://openalex\.org/W[0-9]+")
MAX_RESULTS = 100


def normalize(provider: str, response: dict, feature_ids: list[str], registry: Path) -> list[dict]:
    known = registry_ids(registry)
    if not feature_ids or len(set(feature_ids)) != len(feature_ids) or not set(feature_ids) <= known:
        raise ValueError("Unknown or duplicate feature IDs")
    if provider == "openalex":
        items = response["results"]
    elif provider == "crossref":
        items = response["message"]["items"]
    else:
        raise ValueError("Unsupported provider")
    if not isinstance(items, list) or len(items) > MAX_RESULTS:
        raise ValueError("Result count exceeds limit")
    found = {}
    for item in items:
        if not isinstance(item, dict):
            raise ValueError("Malformed bibliographic item")
        if provider == "openalex":
            title = item.get("display_name")
            doi = item.get("doi")
            key = item.get("id")
            year = item.get("publication_year")
        else:
            titles = item.get("title") or []
            title = titles[0] if isinstance(titles,list) and titles else None
            doi = item.get("DOI")
            key = None
            parts = (item.get("published") or {}).get("date-parts") or []
            year = parts[0][0] if parts and parts[0] else None
        if not isinstance(title,str) or not title.strip() or len(title)>2000:
            continue
        if isinstance(doi,str):
            doi = doi.removeprefix("https://doi.org/").lower()
        if isinstance(doi,str) and DOI.fullmatch(doi):
            ref = "https://doi.org/" + doi
            identity = "doi:" + doi
        elif provider=="openalex" and isinstance(key,str) and OPENALEX.fullmatch(key):
            ref, identity, doi = key, key, None
        else:
            continue
        check_url(ref)
        if type(year) is not int or not 1000 <= year <= 2100:
            year = None
        if identity in found:
            continue
        found[identity] = {
            "candidate_id": hashlib.sha256(identity.encode()).hexdigest(),
            "provider":provider,"title":title,"doi":doi,"source_url":ref,
            "year":year,"feature_ids":sorted(feature_ids),
            "state":"candidate","local_processing":False,
            "rights_status":"unreviewed",
        }
    return list(found.values())


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--provider",choices=["openalex","crossref"],required=True)
    for name in ("input","registry","out"):
        p.add_argument("--"+name,type=Path,required=True)
    p.add_argument("--feature",action="append",required=True)
    a=p.parse_args()
    data=json.loads(bounded_read(private_path(a.input),5_000_000))
    results=normalize(a.provider,data,a.feature,a.registry)
    out=private_path(a.out)
    out.parent.mkdir(parents=True,exist_ok=True)
    write_private(out, ("\n".join(json.dumps(r,ensure_ascii=False) for r in results)+"\n").encode())
    print(json.dumps({"candidates":len(results),"rights_review_required":True}))

if __name__=="__main__":
    main()
