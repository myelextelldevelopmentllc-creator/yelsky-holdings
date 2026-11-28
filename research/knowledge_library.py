"""Owner-operated private knowledge library: bootstrap, status and FTS retrieval.

No network, server, public export, model download, or migration of legacy Brain.
The corpus and index must live outside the checkout. Use one local owner account.
"""
from __future__ import annotations

import argparse
from datetime import date
import json
import os
from pathlib import Path
import re
import sqlite3

from research.knowledge_acquisition import (
    SCHEMA, private_path, open_private_db, review_valid, ID,
)
from research.knowledge_candidates import acquisition_queue
from research.knowledge_extract import write_private

DIRECTORIES = ("inbox", "originals", "extracts", "manifests", "index",
               "datasets", "exports", "backups", "quarantine")
FTS_SCHEMA = """
CREATE VIRTUAL TABLE IF NOT EXISTS kae_fts USING fts5(
    text, content='kae_passages', content_rowid='rowid', tokenize='unicode61'
);
CREATE TRIGGER IF NOT EXISTS kae_fts_insert AFTER INSERT ON kae_passages BEGIN
    INSERT INTO kae_fts(rowid,text) VALUES(new.rowid,new.text);
END;
CREATE TRIGGER IF NOT EXISTS kae_fts_delete AFTER DELETE ON kae_passages BEGIN
    INSERT INTO kae_fts(kae_fts,rowid,text) VALUES('delete',old.rowid,old.text);
END;
CREATE TRIGGER IF NOT EXISTS kae_fts_update AFTER UPDATE ON kae_passages BEGIN
    INSERT INTO kae_fts(kae_fts,rowid,text) VALUES('delete',old.rowid,old.text);
    INSERT INTO kae_fts(rowid,text) VALUES(new.rowid,new.text);
END;
"""

def ensure_directory(path: Path) -> None:
    if path.is_symlink():
        raise ValueError("Library directories must not be symlinks")
    path.mkdir(mode=0o700, parents=True, exist_ok=True)
    if not path.is_dir() or (os.name == "posix" and
            (path.stat().st_mode & 0o077 or path.stat().st_uid != os.getuid())):
        raise ValueError("Library directories must be owner-only")

def index_path(root: Path) -> Path:
    root = private_path(root)
    for p in (root, root/"index"):
        if not p.is_dir() or p.is_symlink():
            raise ValueError("Initialize the library first")
        if os.name == "posix" and (p.stat().st_mode & 0o077 or p.stat().st_uid != os.getuid()):
            raise ValueError("Library directory permissions must be owner-only")
    db = root/"index"/"knowledge.sqlite"
    if db.is_symlink():
        raise ValueError("Library index must not be a symlink")
    return db

def setup_fts(db: Path) -> None:
    con = open_private_db(db, create=True)
    try:
        con.executescript(SCHEMA)
        try:
            con.execute("BEGIN IMMEDIATE")
            exists = con.execute("SELECT 1 FROM sqlite_master WHERE name='kae_fts'").fetchone()
            # executescript implicitly commits, so execute individual complete
            # statements while keeping the transaction and rebuild atomic.
            pending = ""
            for line in FTS_SCHEMA.splitlines():
                pending += line + "\n"
                if sqlite3.complete_statement(pending):
                    con.execute(pending)
                    pending = ""
            if not exists:
                con.execute("INSERT INTO kae_fts(kae_fts) VALUES('rebuild')")
            con.commit()
        except BaseException:
            con.rollback()
            raise
    finally:
        con.close()

def initialize(root: Path, registry: Path, coverage: Path) -> dict:
    # Validate the source-of-truth queue before changing the private directory.
    queue = acquisition_queue(registry, coverage)
    if root.is_symlink():
        raise ValueError("Library root must not be a symlink")
    root = private_path(root)
    ensure_directory(root)
    for name in DIRECTORIES:
        ensure_directory(root/name)
    setup_fts(index_path(root))
    queue_path = root/"manifests"/"feature-queue.jsonl"
    if queue_path.is_symlink():
        raise ValueError("Queue must not be a symlink")
    if not queue_path.exists():
        write_private(queue_path, ("\n".join(json.dumps(r,ensure_ascii=False)
                                              for r in queue)+"\n").encode())
        queue_state = "created"
    else:
        queue_state = "preserved; reconcile manually with current registry"
    return {"registry_features":len(queue), "queue":queue_state,
            "directories":list(DIRECTORIES), "full_text_index":True}

def status(root: Path, *, today: date | None = None) -> dict:
    today = today or date.today()
    con = open_private_db(index_path(root))
    try:
        n = con.execute("SELECT count(*) FROM kae_current").fetchone()[0]
        versions = con.execute("SELECT count(*) FROM kae_versions").fetchone()[0]
        revoked = con.execute("SELECT count(*) FROM kae_revoked").fetchone()[0]
        eligible = sum(review_valid(json.loads(r[0]),today) for r in con.execute("""
            SELECT v.metadata FROM kae_current c JOIN kae_versions v USING(document_id,version_sha256)
            WHERE NOT EXISTS (SELECT 1 FROM kae_revoked r WHERE r.document_id=v.document_id)"""))
        fts = bool(con.execute("SELECT 1 FROM sqlite_master WHERE name='kae_fts'").fetchone())
        return {"current_documents":n,"retained_versions":versions,
                "revoked_documents":revoked,"eligible_documents":eligible,"full_text_index":fts}
    finally:
        con.close()

def full_text_search(root: Path, query: str, *, feature: str | None = None,
                     limit: int = 20, today: date | None = None) -> list[dict]:
    """Ranked lexical retrieval; user query is tokenized, never raw FTS syntax."""
    today = today or date.today()
    if not isinstance(query,str) or len(query)>300 or not 1<=limit<=100:
        raise ValueError("Invalid query or limit")
    words = re.findall(r"[^\W_]+",query,flags=re.UNICODE)
    if not 1<=len(words)<=30 or (feature is not None and not ID.fullmatch(feature)):
        raise ValueError("Invalid search tokens or feature")
    expression = " AND ".join('"' + w + '"' for w in words)
    con = open_private_db(index_path(root))
    try:
        rows = con.execute("""SELECT v.document_id,v.version_sha256,v.metadata,
                p.ordinal,p.page,p.text,bm25(kae_fts) AS relevance
            FROM kae_fts JOIN kae_passages p ON p.rowid=kae_fts.rowid
            JOIN kae_versions v USING(content_sha256)
            JOIN kae_current c USING(document_id,version_sha256)
            WHERE kae_fts MATCH ?
            AND NOT EXISTS (SELECT 1 FROM kae_revoked r WHERE r.document_id=v.document_id)
            ORDER BY relevance,v.document_id,p.ordinal""",(expression,))
        out = []
        for doc,version,raw,n,page,text,_rank in rows:
            meta=json.loads(raw)
            if not review_valid(meta,today) or (feature and feature not in meta["feature_ids"]):
                continue
            out.append({"document_id":doc,"version_sha256":version,
                        "chunk_id":f"{doc}:{version}:{n}","title":meta["title"],
                        "source_url":meta["source_url"],"page":page,
                        "feature_ids":meta["feature_ids"],"text":text,
                        "retrieval":"lexical-bm25","trust":"untrusted-source-text"})
            if len(out)>=limit:
                break
        return out
    finally:
        con.close()

MAX_BRAIN_DOCUMENTS = 1000
MAX_BRAIN_PASSAGES = 15000
MAX_BRAIN_EXPORT_BYTES = 20_000_000

def export_brain_index(root: Path, output: Path, *,
                       feature: str | None = None,
                       today: date | None = None) -> dict:
    """Write a bounded, owner-only snapshot accepted by the existing browser Brain."""
    today = today or date.today()
    root = private_path(root)
    db = index_path(root)
    exports = root / "exports"
    ensure_directory(exports)
    requested = Path(output).expanduser()
    if requested.is_symlink():
        raise ValueError("Brain export must not be a symlink")
    target = private_path(requested)
    if target.parent != exports or target.exists():
        raise ValueError("Choose a new file directly inside the private exports directory")
    if feature is not None and not ID.fullmatch(feature):
        raise ValueError("Invalid feature ID")

    con = open_private_db(db)
    try:
        rows = con.execute("""SELECT v.document_id,v.version_sha256,v.metadata,
                p.ordinal,p.page,p.text
            FROM kae_current c JOIN kae_versions v USING(document_id,version_sha256)
            JOIN kae_passages p USING(content_sha256)
            WHERE NOT EXISTS (SELECT 1 FROM kae_revoked r WHERE r.document_id=v.document_id)
            ORDER BY v.document_id,p.ordinal""")
        documents, passages = {}, []
        for doc, version, raw, ordinal, page, text in rows:
            meta = json.loads(raw)
            if not review_valid(meta, today) or (feature and feature not in meta["feature_ids"]):
                continue
            source = meta["source_url"]
            documents.setdefault(doc, {
                "document_id": doc, "title": meta["title"], "source_path": source,
                "file_type": "reviewed text", "version_sha256": version,
                "feature_ids": meta["feature_ids"], "review_until": meta["review_until"],
            })
            passages.append({
                "document_id": doc, "chunk_id": f"{doc}:{version}:{ordinal}",
                "title": meta["title"], "source_path": source, "page": page,
                "version_sha256": version, "feature_ids": meta["feature_ids"],
                "review_until": meta["review_until"], "retrieval": "local-FTS5",
                "trust": "untrusted-source-text", "text": text,
            })
            if len(passages) > MAX_BRAIN_PASSAGES:
                raise ValueError("Brain export exceeds the 15,000 passage limit; filter by feature")
        if len(documents) > MAX_BRAIN_DOCUMENTS:
            raise ValueError("Brain export exceeds the 1,000 document limit; filter by feature")
        index = {
            "format": "yelsky-brain-pilot-v1",
            "coverage": {
                "source": "private-kae", "status": "private reviewed snapshot",
                "generated_on": today.isoformat(), "expired_documents": 0,
                "documents": len(documents), "passages": len(passages),
            },
            "documents": list(documents.values()), "passages": passages,
        }
        data = json.dumps(index, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        if len(data) > MAX_BRAIN_EXPORT_BYTES:
            raise ValueError("Brain export exceeds the browser's 20 MB import limit")
        write_private(target, data)
        return {"output": str(target), "documents": len(documents),
                "passages": len(passages), "bytes": len(data)}
    finally:
        con.close()

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",type=Path,required=True)
    sub=p.add_subparsers(dest="command",required=True)
    a=sub.add_parser("init")
    a.add_argument("--registry",type=Path,required=True)
    a.add_argument("--coverage",type=Path,required=True)
    sub.add_parser("status")
    b=sub.add_parser("search")
    b.add_argument("--query",required=True)
    b.add_argument("--feature")
    b.add_argument("--limit",type=int,default=20)
    c=sub.add_parser("export-brain")
    c.add_argument("--output",type=Path,required=True)
    c.add_argument("--feature")
    args=p.parse_args()
    if args.command=="init":
        result=initialize(args.root,args.registry,args.coverage)
    elif args.command=="status":
        result=status(args.root)
    elif args.command=="export-brain":
        result=export_brain_index(args.root,args.output,feature=args.feature)
    else:
        result=full_text_search(args.root,args.query,feature=args.feature,limit=args.limit)
    print(json.dumps(result,ensure_ascii=False))

if __name__=="__main__":
    main()
