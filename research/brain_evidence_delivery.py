"""Opt-in owner-local evidence delivery with a transactional redacted receipt.

Trusted application code only. No HTTP or model tool, network, provider access
or publication authorization. Existing read-only search remains unchanged.
"""
from datetime import date, datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import time
from uuid import uuid4
from zoneinfo import ZoneInfo

from research.knowledge_acquisition import open_private_db, review_valid
from research.knowledge_library import index_path

MAX_REFERENCES = 50
MAX_RESPONSE_BYTES = 512_000
MAX_AUDIT_ROWS = 100_000
DEADLINE_SECONDS = 2.0
PASSAGE_ID = re.compile(r"([A-Za-z0-9][A-Za-z0-9_.:-]{0,127}):([a-f0-9]{64}):(0|[1-9][0-9]{0,6})\Z")
SHA256 = re.compile(r"[a-f0-9]{64}\Z")
FEATURE = re.compile(r"YEL-[A-Z]+-[0-9]{3}\Z")
AUDIT_TABLE = """CREATE TABLE IF NOT EXISTS brain_delivery_audit_v1(
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    receipt_id TEXT NOT NULL UNIQUE,
    recorded_at_utc TEXT NOT NULL,
    review_date TEXT NOT NULL,
    outcome TEXT NOT NULL CHECK(outcome IN
        ('delivered','invalid_request','ineligible','integrity_mismatch','response_limit')),
    requested_count INTEGER NOT NULL CHECK(requested_count BETWEEN 0 AND 50),
    delivered_count INTEGER NOT NULL CHECK(delivered_count BETWEEN 0 AND 50)
)"""
AUDIT_NO_UPDATE = """CREATE TRIGGER IF NOT EXISTS brain_delivery_audit_no_update
    BEFORE UPDATE ON brain_delivery_audit_v1
    BEGIN SELECT RAISE(ABORT,'append-only audit'); END"""
AUDIT_NO_DELETE = """CREATE TRIGGER IF NOT EXISTS brain_delivery_audit_no_delete
    BEFORE DELETE ON brain_delivery_audit_v1
    BEGIN SELECT RAISE(ABORT,'append-only audit'); END"""


def _connect(root):
    if os.name != "posix" or Path(root).is_symlink():
        raise ValueError("owner-only POSIX library required")
    db = index_path(root)
    if not db.is_file():
        raise ValueError("existing index required")
    con = open_private_db(db, create=True)
    try:
        con.execute("PRAGMA busy_timeout=100")
        con.execute("PRAGMA synchronous=FULL")
        return con
    except BaseException:
        con.close()
        raise


def initialize_audit(root: Path) -> None:
    """Explicit owner initialization; never invoked implicitly during delivery."""
    con = _connect(root)
    try:
        with con:
            con.execute("BEGIN IMMEDIATE")
            # Do not initialize a non-KAE database or a new empty library.
            con.execute("SELECT document_id FROM kae_current LIMIT 0")
            con.execute(AUDIT_TABLE)
            con.execute(AUDIT_NO_UPDATE)
            con.execute(AUDIT_NO_DELETE)
    finally:
        con.close()


def _validate(refs, feature):
    if not isinstance(feature, str) or not FEATURE.fullmatch(feature):
        raise ValueError("invalid feature")
    if type(refs) is not list or not 1 <= len(refs) <= MAX_REFERENCES:
        raise ValueError("invalid count")
    seen = set()
    parsed = []
    for ref in refs:
        if type(ref) is not dict or set(ref) != {"passage_id", "text_sha256"}:
            raise ValueError("invalid reference")
        pid, digest = ref["passage_id"], ref["text_sha256"]
        if not isinstance(pid, str) or not isinstance(digest, str):
            raise ValueError("invalid reference")
        match = PASSAGE_ID.fullmatch(pid)
        if not match or not SHA256.fullmatch(digest) or pid in seen:
            raise ValueError("invalid reference")
        seen.add(pid)
        doc, version, ordinal = match.groups()
        parsed.append((pid, digest, doc, version, int(ordinal)))
    return parsed


def deliver(root: Path, refs: list, *, feature: str,
            today: date | None = None) -> dict:
    """All-or-nothing local delivery from current evidence.

    The trusted host supplies passage IDs and SHA-256 of text it previously
    received. Revalidate scope, current version, rights and text in the same
    SQLite write transaction as the audit insertion. No evidence leaves on
    commit failure. A revocation committed later still requires a new check
    immediately before use. This is not an atomic external publication gate.
    """
    receipt = uuid4().hex
    started = time.monotonic()
    def response(outcome, *, recorded=False, results=()):
        return {"outcome": outcome, "receipt_id": receipt if recorded else None,
                "audit_recorded": recorded, "publication_authorized": False,
                "results": list(results)}
    day = today if today is not None else datetime.now(ZoneInfo("America/New_York")).date()
    if type(day) is not date:
        return response("invalid_request")
    requested = 0
    try:
        parsed = _validate(refs, feature)
        requested = len(parsed)
        outcome = "delivered"
    except (ValueError, TypeError):
        parsed = []
        outcome = "invalid_request"
    deadline = started + DEADLINE_SECONDS
    con = None
    try:
        con = _connect(root)
        con.set_progress_handler(lambda: int(time.monotonic() >= deadline), 1000)
        con.execute("BEGIN IMMEDIATE")
        # No auto-creation: owner must explicitly initialize and retain the log.
        last = con.execute("SELECT COALESCE(MAX(sequence),0) FROM brain_delivery_audit_v1").fetchone()[0]
        if last >= MAX_AUDIT_ROWS:
            raise ValueError("audit capacity")
        results = []
        for pid, digest, doc, version, ordinal in parsed:
            if time.monotonic() >= deadline:
                raise TimeoutError()
            row = con.execute("""SELECT v.metadata,v.content_sha256,p.page,p.text
                FROM kae_current c JOIN kae_versions v USING(document_id,version_sha256)
                JOIN kae_passages p USING(content_sha256)
                WHERE c.document_id=? AND c.version_sha256=? AND p.ordinal=?
                AND NOT EXISTS (SELECT 1 FROM kae_revoked r WHERE r.document_id=c.document_id)
                """, (doc, version, ordinal)).fetchone()
            if row is None:
                outcome = "ineligible"
                break
            raw, content_hash, page, text = row
            meta = json.loads(raw)
            if (hashlib.sha256(raw.encode("utf-8")).hexdigest() != version
                    or meta.get("sha256") != content_hash or meta.get("document_id") != doc
                    or not isinstance(text, str)
                    or hashlib.sha256(text.encode("utf-8")).hexdigest() != digest):
                outcome = "integrity_mismatch"
                break
            if not review_valid(meta, day) or feature not in meta["feature_ids"]:
                outcome = "ineligible"
                break
            results.append({"passage_id": pid, "document_id": doc, "version_sha256": version,
                            "page": page, "title": meta["title"], "source_url": meta["source_url"],
                            "review_until": meta["review_until"], "text": text,
                            "trust": "untrusted-source-text"})
            if len(json.dumps(results, ensure_ascii=False).encode("utf-8")) > MAX_RESPONSE_BYTES:
                outcome = "response_limit"
                break
        if outcome != "delivered":
            results = []
        if time.monotonic() >= deadline:
            raise TimeoutError()
        con.execute("""INSERT INTO brain_delivery_audit_v1
            (receipt_id,recorded_at_utc,review_date,outcome,requested_count,delivered_count)
            VALUES(?,?,?,?,?,?)""", (receipt, datetime.now(timezone.utc).isoformat(),
                                    day.isoformat(), outcome, requested, len(results)))
        con.commit()
        return response(outcome, recorded=True, results=results)
    except (sqlite3.Error, OSError, ValueError, TypeError, KeyError, AttributeError,
            TimeoutError, UnicodeError, RecursionError):
        return response("unavailable")
    finally:
        if con is not None:
            con.close()
