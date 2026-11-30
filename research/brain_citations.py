"""Owner-local citation integrity gate, not a semantic entailment engine.

Trusted host code supplies a library root and candidate claims. No model
invocation, network, writes, or publication authorization.
"""
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import time

from research.knowledge_acquisition import ID, open_private_db, review_valid
from research.knowledge_library import index_path

MAX_CLAIMS = 50
MAX_CITATIONS = 5
MAX_TEXT = 1500
MAX_REQUEST_BYTES = 256_000
DEADLINE_SECONDS = 2
PASSAGE = re.compile(r"([A-Za-z0-9][A-Za-z0-9_.:-]{0,127}):([a-f0-9]{64}):(0|[1-9][0-9]{0,6})\Z")
FEATURE = re.compile(r"YEL-[A-Z]+-[0-9]{3}\Z")


def _validate(claims, feature):
    if feature is not None and (not isinstance(feature, str) or not FEATURE.fullmatch(feature)):
        raise ValueError("invalid_feature")
    if type(claims) is not list or not 1 <= len(claims) <= MAX_CLAIMS:
        raise ValueError("invalid_claim_count")
    seen = set()
    for claim in claims:
        if type(claim) is not dict or set(claim) != {"claim_id", "kind", "text", "citations"}:
            raise ValueError("invalid_claim")
        cid = claim["claim_id"]
        if not isinstance(cid, str) or not ID.fullmatch(cid) or cid in seen:
            raise ValueError("invalid_claim_identity")
        seen.add(cid)
        if claim["kind"] not in ("verbatim", "assertion"):
            raise ValueError("invalid_claim_kind")
        text = claim["text"]
        if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT or "\x00" in text:
            raise ValueError("invalid_claim_text")
        refs = claim["citations"]
        if type(refs) is not list or len(refs) > MAX_CITATIONS:
            raise ValueError("invalid_citations")
        cited = set()
        for ref in refs:
            if type(ref) is not dict or set(ref) != {"passage_id", "quote"}:
                raise ValueError("invalid_citation")
            pid, quote = ref["passage_id"], ref["quote"]
            if not isinstance(pid, str) or not PASSAGE.fullmatch(pid) or pid in cited:
                raise ValueError("invalid_passage_identity")
            cited.add(pid)
            if not isinstance(quote, str) or not quote.strip() or len(quote) > MAX_TEXT or "\x00" in quote:
                raise ValueError("invalid_quote")
    if len(json.dumps(claims, ensure_ascii=False).encode("utf-8")) > MAX_REQUEST_BYTES:
        raise ValueError("request_budget")


def verify_claims(root: Path, claims: list, *, feature: str | None = None,
                  today: date | None = None) -> dict:
    """Re-read current reviewed evidence in a single read-only DB snapshot.

    Verbatim status requires the entire claim to equal an entire eligible
    passage, not merely a substring. Assertions always require human semantic
    review. Even verbatim status does not establish truth or authorize release.
    No source text, claim text, source paths or exception strings are returned.
    """
    started = time.monotonic()
    def result(outcome, rows=()):
        return {"outcome": outcome, "claims": list(rows),
                "publication_authorized": False,
                "semantic_verification": False,
                "elapsed_ms": round((time.monotonic() - started) * 1000, 3)}
    try:
        _validate(claims, feature)
    except (ValueError, TypeError, UnicodeError):
        return result("invalid_request")
    today = today or date.today()
    deadline = started + DEADLINE_SECONDS
    try:
        con = open_private_db(index_path(root))
        try:
            con.execute("PRAGMA busy_timeout=100")
            con.set_progress_handler(lambda: int(time.monotonic() >= deadline), 1000)
            con.execute("BEGIN")
            rows = []
            for claim in claims:
                refs = []
                whole = False
                for ref in claim["citations"]:
                    if time.monotonic() >= deadline:
                        raise TimeoutError()
                    doc, version, ordinal = PASSAGE.fullmatch(ref["passage_id"]).groups()
                    row = con.execute("""SELECT v.metadata,v.content_sha256,p.text
                        FROM kae_current c JOIN kae_versions v USING(document_id,version_sha256)
                        JOIN kae_passages p USING(content_sha256)
                        WHERE c.document_id=? AND c.version_sha256=? AND p.ordinal=?
                        AND NOT EXISTS (SELECT 1 FROM kae_revoked r WHERE r.document_id=c.document_id)
                        """, (doc, version, int(ordinal))).fetchone()
                    status = "ineligible_or_missing"
                    if row is not None:
                        raw, content_hash, passage_text = row
                        meta = json.loads(raw)
                        if (hashlib.sha256(raw.encode("utf-8")).hexdigest() != version
                                or meta.get("sha256") != content_hash
                                or meta.get("document_id") != doc):
                            status = "metadata_integrity_failure"
                        elif review_valid(meta, today) and (feature is None or feature in meta["feature_ids"]):
                            if ref["quote"] == passage_text:
                                status = "whole_passage_match"
                                whole |= claim["text"] == passage_text
                            elif ref["quote"] in passage_text:
                                status = "partial_quote_match"
                            else:
                                status = "quote_mismatch"
                    refs.append(status)
                if not refs:
                    decision = "abstain_no_citations"
                elif any(x not in ("whole_passage_match", "partial_quote_match") for x in refs):
                    decision = "abstain_invalid_evidence"
                elif claim["kind"] == "verbatim" and len(refs) == 1 and whole:
                    decision = "verified_verbatim_only"
                else:
                    decision = "abstain_semantic_review_required"
                rows.append({"claim_index": len(rows), "decision": decision, "citation_statuses": refs})
            if time.monotonic() >= deadline:
                raise TimeoutError()
            return result("review_complete", rows)
        finally:
            con.close()
    except (sqlite3.Error, OSError, ValueError, TypeError, KeyError, AttributeError, TimeoutError, UnicodeError):
        return result("unavailable")
