"""Private, incremental research intake; no network or production activation.

Input is an explicit, reviewed JSONL manifest of UTF-8 extracted text files.
Do not infer processing rights from public availability or a Notion status.
"""
from __future__ import annotations

import argparse
import csv
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import sqlite3
from urllib.parse import urlsplit

REPO = Path(__file__).resolve().parents[1]
MAX_DOC = 5_000_000
MAX_BATCH = 50_000_000
MAX_ROWS = 1000
ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}\Z")
PAGE = re.compile(r"^## Page ([1-9][0-9]*)\s*$", re.MULTILINE)
FIELDS = {"document_id", "path", "title", "source_url", "feature_ids", "sha256",
          "reviewer", "reviewed_on", "review_until", "rights_evidence",
          "local_processing", "origin", "source_revision"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS kae_versions(
 document_id TEXT NOT NULL, version_sha256 TEXT NOT NULL,
 content_sha256 TEXT NOT NULL, metadata TEXT NOT NULL,
 PRIMARY KEY(document_id,version_sha256));
CREATE TABLE IF NOT EXISTS kae_current(
 document_id TEXT PRIMARY KEY, version_sha256 TEXT NOT NULL,
 FOREIGN KEY(document_id,version_sha256)
 REFERENCES kae_versions(document_id,version_sha256));
CREATE TABLE IF NOT EXISTS kae_passages(
 content_sha256 TEXT NOT NULL, ordinal INTEGER NOT NULL,
 page INTEGER, text TEXT NOT NULL, PRIMARY KEY(content_sha256,ordinal));
"""

def private_path(path: Path) -> Path:
    path = path.expanduser().resolve()
    if path.is_relative_to(REPO):
        raise ValueError("Private corpus and exports must remain outside the repository")
    return path

def bounded_read(path: Path, limit: int) -> bytes:
    with path.open("rb") as handle:
        data = handle.read(limit + 1)
    if len(data) > limit:
        raise ValueError("Input exceeds size limit")
    return data

def registry_ids(path: Path) -> set[str]:
    with path.open(encoding="utf-8", newline="") as handle:
        ids = [row["Feature ID"] for row in csv.DictReader(handle)]
    if not ids or len(ids) != len(set(ids)) or any(not ID.fullmatch(x) for x in ids):
        raise ValueError("Invalid feature registry")
    return set(ids)

def check_url(value: str) -> None:
    u = urlsplit(value)
    if u.scheme != "https" or not u.hostname or u.username or u.password:
        raise ValueError("Use a credential-free HTTPS source reference")

def review_valid(row: dict, today: date) -> bool:
    return (row["local_processing"] is True and
            date.fromisoformat(row["reviewed_on"]) <= today <=
            date.fromisoformat(row["review_until"]))

def prepare(row: dict, root: Path, known: set[str], today: date):
    if not isinstance(row, dict) or set(row) != FIELDS:
        raise ValueError("Unexpected manifest fields")
    for key in FIELDS - {"feature_ids", "local_processing"}:
        if not isinstance(row[key], str) or not row[key].strip() or len(row[key]) > 4000:
            raise ValueError("Invalid metadata: " + key)
    if not ID.fullmatch(row["document_id"]) or row["origin"] not in {"local", "notion-export"}:
        raise ValueError("Invalid document identity or origin")
    check_url(row["source_url"])
    if not review_valid(row, today):
        raise ValueError("Local processing permission missing, future-dated or expired")
    features = row["feature_ids"]
    if (not isinstance(features, list) or not features or
            any(not isinstance(x, str) or x not in known for x in features) or
            len(features) != len(set(features))):
        raise ValueError("Unknown or duplicate feature ID")
    rel = Path(row["path"])
    path = (root / rel).resolve()
    if rel.is_absolute() or not path.is_relative_to(root) or path.suffix.lower() not in {".txt", ".md"}:
        raise ValueError("Only contained UTF-8 text or Markdown inputs are supported")
    if not path.is_file():
        raise ValueError("Missing text source")
    raw = bounded_read(path, MAX_DOC)
    digest = hashlib.sha256(raw).hexdigest()
    if digest != row["sha256"]:
        raise ValueError("Source checksum mismatch")
    body = raw.decode("utf-8")
    if not body.strip() or "\x00" in body:
        raise ValueError("Empty or invalid text source")
    metadata = {k: v for k, v in row.items() if k != "path"}
    metadata["feature_ids"] = sorted(features)
    serialized = json.dumps(metadata, sort_keys=True, ensure_ascii=False)
    version = hashlib.sha256(serialized.encode()).hexdigest()
    return metadata, serialized, version, digest, body, len(raw)

def passages(body: str):
    parts = PAGE.split(body)
    sections = [(None, parts[0])] + [(int(parts[i]), parts[i+1]) for i in range(1,len(parts),2)]
    ordinal = 0
    for page, text in sections:
        for start in range(0, len(text), 1500):
            chunk = text[start:start+1500].strip()
            if chunk:
                yield ordinal, page, chunk
                ordinal += 1

def ingest(manifest: Path, root: Path, db: Path, registry: Path,
           *, today: date | None = None) -> dict:
    today = today or date.today()
    manifest, root, db = map(private_path, (manifest, root, db))
    known = registry_ids(registry)
    raw = bounded_read(manifest, 10_000_000).decode("utf-8")
    lines = [line for line in raw.splitlines() if line.strip()]
    if not lines or len(lines) > MAX_ROWS:
        raise ValueError("Manifest batch must contain 1–1000 entries")
    prepared, seen, total = [], set(), 0
    for line in lines:
        item = prepare(json.loads(line), root, known, today)
        doc = item[0]["document_id"]
        if doc in seen:
            raise ValueError("Duplicate document ID in batch")
        seen.add(doc)
        total += item[-1]
        if total > MAX_BATCH:
            raise ValueError("Batch text limit exceeded")
        prepared.append(item)
    db.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(db)
    try:
        con.execute("PRAGMA foreign_keys=ON")
        con.executescript(SCHEMA)
        inserted = unchanged = 0
        with con:
            con.execute("BEGIN IMMEDIATE")
            for metadata, serialized, version, digest, body, _ in prepared:
                doc = metadata["document_id"]
                current = con.execute("SELECT version_sha256 FROM kae_current WHERE document_id=?", (doc,)).fetchone()
                if current and current[0] == version:
                    unchanged += 1
                    continue
                # Refuse silent rollback to a previously superseded record.
                old = con.execute("SELECT 1 FROM kae_versions WHERE document_id=? AND version_sha256=?", (doc,version)).fetchone()
                if old:
                    raise ValueError("Superseded version cannot be reactivated")
                if current:
                    prev = json.loads(con.execute("SELECT metadata FROM kae_versions WHERE document_id=? AND version_sha256=?", (doc,current[0])).fetchone()[0])
                    if metadata["reviewed_on"] < prev["reviewed_on"]:
                        raise ValueError("Older review cannot replace current revision")
                con.execute("INSERT INTO kae_versions VALUES (?,?,?,?)", (doc,version,digest,serialized))
                con.executemany("INSERT OR IGNORE INTO kae_passages VALUES (?,?,?,?)",
                                ((digest,n,p,t) for n,p,t in passages(body)))
                con.execute("INSERT INTO kae_current VALUES (?,?) ON CONFLICT(document_id) DO UPDATE SET version_sha256=excluded.version_sha256",(doc,version))
                inserted += 1
        return {"inserted_versions": inserted, "unchanged": unchanged, "input_documents": len(prepared)}
    finally:
        con.close()

def search(db: Path, query: str, *, feature: str | None = None,
           limit: int = 20, today: date | None = None) -> list[dict]:
    """Local-only literal search; only current, unexpired reviewed versions."""
    today = today or date.today()
    if not query.strip() or len(query) > 300 or not 1 <= limit <= 100:
        raise ValueError("Invalid search parameters")
    con = sqlite3.connect(private_path(db).as_uri() + "?mode=ro", uri=True)
    try:
        rows = con.execute("""SELECT v.document_id,v.version_sha256,v.metadata,p.ordinal,p.page,p.text
            FROM kae_current c JOIN kae_versions v USING(document_id,version_sha256)
            JOIN kae_passages p USING(content_sha256)
            WHERE instr(lower(p.text),lower(?))>0 ORDER BY v.document_id,p.ordinal""",(query,))
        out = []
        for doc, version, raw, ordinal, page, text in rows:
            meta = json.loads(raw)
            if not review_valid(meta,today) or (feature and feature not in meta["feature_ids"]):
                continue
            out.append({"document_id":doc,"version_sha256":version,"chunk_id":f"{doc}:{version}:{ordinal}",
                        "title":meta["title"],"source_url":meta["source_url"],"page":page,
                        "feature_ids":meta["feature_ids"],"text":text})
            if len(out) == limit:
                break
        return out
    finally:
        con.close()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command",required=True)
    a = sub.add_parser("ingest")
    for name in ("manifest","root","db","registry"):
        a.add_argument("--"+name,type=Path,required=True)
    b = sub.add_parser("search")
    b.add_argument("--db",type=Path,required=True)
    b.add_argument("--query",required=True)
    b.add_argument("--feature")
    args = parser.parse_args()
    if args.command == "ingest":
        result = ingest(args.manifest,args.root,args.db,args.registry)
    else:
        result = search(args.db,args.query,feature=args.feature)
    print(json.dumps(result,ensure_ascii=False))

if __name__ == "__main__":
    main()
