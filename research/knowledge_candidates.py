"""Offline bridge for research discovery queues and Notion CSV metadata.

Candidate records never confer permission to ingest document contents.
"""
from __future__ import annotations
import argparse
import csv
import json
from pathlib import Path
import re
from research.knowledge_acquisition import private_path, registry_ids, check_url, bounded_read

FEATURE = re.compile(r"\bYEL-[A-Z]+-\d{3}\b")

def notion_candidates(path: Path, registry: Path) -> list[dict]:
    """Read a Research Library CSV export, not the Notion API or attachments.

    The export must retain the Name, Reference, Rights, Status and Features
    properties; feature titles must contain permanent IDs. Unknown IDs fail.
    """
    import io
    raw = bounded_read(private_path(path), 10_000_000).decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(raw))
    if not {"Name","Reference","Rights","Status","Features"}.issubset(reader.fieldnames or []):
        raise ValueError("Missing Notion research export columns")
    known = registry_ids(registry)
    result = []
    for row in reader:
        title = row["Name"].strip()
        url = row["Reference"].strip()
        features = sorted(set(FEATURE.findall(row["Features"])))
        if not title or not features or not set(features) <= known:
            raise ValueError("Candidate requires known permanent feature IDs")
        check_url(url)
        result.append({"title":title,"source_url":url,"feature_ids":features,
                       "notion_status":row["Status"],"reported_rights":row["Rights"],
                       "local_processing":False,"state":"candidate"})
        if len(result)>1000:
            raise ValueError("Notion export exceeds 1000 rows; split into batches")
    return result

def acquisition_queue(registry: Path, coverage: Path) -> list[dict]:
    """Derive a complete feature queue without claiming candidate source rights."""
    known = registry_ids(registry)
    with registry.open(encoding="utf-8",newline="") as h:
        features = list(csv.DictReader(h))
    with coverage.open(encoding="utf-8",newline="") as h:
        rows = list(csv.DictReader(h))
    by_id = {r["Feature ID"]:r for r in rows}
    if set(by_id)!=known or len(rows)!=len(known):
        raise ValueError("Feature coverage does not match registry")
    return [{"feature_id":r["Feature ID"],"feature":r["Feature"],"priority":r["Priority"],
             "registry_status":r["Status"],"candidate_sources":by_id[r["Feature ID"]]["v0.2 feature-specific candidate sources"],
             "scope_gap":by_id[r["Feature ID"]]["Scope and gap"],
             "verification":by_id[r["Feature ID"]]["Verification"],
             "state":"needs-review"} for r in features]

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--registry",type=Path,required=True)
    p.add_argument("--out",type=Path,required=True)
    g=p.add_mutually_exclusive_group(required=True)
    g.add_argument("--notion-csv",type=Path)
    g.add_argument("--coverage",type=Path)
    a=p.parse_args()
    data=notion_candidates(a.notion_csv,a.registry) if a.notion_csv else acquisition_queue(a.registry,a.coverage)
    out=private_path(a.out)
    out.parent.mkdir(parents=True,exist_ok=True)
    with out.open("x",encoding="utf-8") as h:
        for row in data:
            h.write(json.dumps(row,ensure_ascii=False)+"\n")
    print(json.dumps({"candidate_records":len(data)}))

if __name__=="__main__":
    main()
