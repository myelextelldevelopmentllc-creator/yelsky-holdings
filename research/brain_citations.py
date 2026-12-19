"""Owner-local citation integrity gate, not a semantic entailment engine.

Trusted host code supplies a library root and candidate claims. No model
invocation, network, writes, or publication authorization.
"""
from dataclasses import dataclass
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import time

from research.knowledge_acquisition import ID, MAX_DOC, open_private_db, passages, review_valid
from research.knowledge_library import index_path

MAX_CLAIMS = 50
MAX_CITATIONS = 5
MAX_TEXT = 1500
MAX_REQUEST_BYTES = 256_000
DEADLINE_SECONDS = 2
MAX_REVIEWED_BYTES = 50_000_000
MAX_ROSTER = 15_000
MAX_METADATA_BYTES = 256_000
SHA256 = re.compile(r"[a-f0-9]{64}\Z")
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


@dataclass(frozen=True)
class ReviewedExtract:
    """Trusted host-supplied, independently retained digest and reviewed extract.

    The host binds this receipt to (document_id, version_sha256), outside the
    mutable index. Neither an indexed passage nor model output is a receipt.
    This proves extract membership, not original PDF rendering or source truth.
    """
    sha256: str
    data: bytes


def _roster(con, receipt, content_hash, deadline, budget):
    if receipt is None:
        return "reviewed_extract_required", None
    if (type(receipt) is not ReviewedExtract or not isinstance(receipt.sha256, str)
            or not SHA256.fullmatch(receipt.sha256) or type(receipt.data) is not bytes
            or not 1 <= len(receipt.data) <= MAX_DOC or receipt.sha256 != content_hash):
        return "reviewed_extract_mismatch", None
    budget[0] += len(receipt.data)
    if budget[0] > MAX_REVIEWED_BYTES:
        return "reviewed_extract_budget", None
    if hashlib.sha256(receipt.data).hexdigest() != receipt.sha256:
        return "reviewed_extract_mismatch", None
    try:
        body = receipt.data.decode("utf-8")
        if not body.strip() or "\x00" in body:
            return "reviewed_extract_mismatch", None
        # Regenerate the complete ordered roster from the reviewed bytes;
        # verify every DB row, not just the cited ordinal. Bound hostile rows.
        rows = con.execute("""SELECT ordinal,page,
            CASE WHEN typeof(text)='text' AND length(CAST(text AS BLOB))<=? THEN text END
            FROM kae_passages WHERE content_sha256=? ORDER BY ordinal LIMIT ?""",
            (MAX_TEXT * 4, content_hash, MAX_ROSTER + 1))
        expected = {}
        for n, page, text in passages(body):
            if time.monotonic() >= deadline:
                raise TimeoutError()
            if n >= MAX_ROSTER:
                return "passage_integrity_failure", None
            actual = rows.fetchone()
            if (actual is None or type(actual[0]) is not int
                    or (actual[1] is not None and type(actual[1]) is not int)
                    or actual != (n, page, text)):
                return "passage_integrity_failure", None
            expected[n] = text
        if not expected or rows.fetchone() is not None:
            return "passage_integrity_failure", None
        return "eligible", expected
    except (ValueError, UnicodeError, OverflowError):
        return "reviewed_extract_mismatch", None


def verify_claims(root: Path, claims: list, *, feature: str | None = None,
                  today: date | None = None,
                  reviewed_extracts: dict[tuple[str, str], ReviewedExtract] | None = None) -> dict:
    """Re-read current reviewed evidence in a single read-only DB snapshot.

    Verbatim status requires the entire claim to equal an entire eligible
    passage, not merely a substring. Assertions always require human semantic
    review. Even verbatim status does not establish truth or authorize release.
    A trusted host must independently supply reviewed extracts keyed by exact
    document/version, with retained digest; missing receipts abstain. No source
    text, claim text, source paths or exception strings are returned.
    """
    started = time.monotonic()
    def result(outcome, rows=()):
        return {"outcome": outcome, "claims": list(rows),
                "publication_authorized": False,
                "semantic_verification": False,
                "elapsed_ms": round((time.monotonic() - started) * 1000, 3)}
    try:
        _validate(claims, feature)
        if reviewed_extracts is not None and (type(reviewed_extracts) is not dict
                or len(reviewed_extracts) > MAX_CLAIMS * MAX_CITATIONS):
            raise ValueError("invalid_reviewed_extracts")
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
            checked = {}
            budget = [0]
            for claim in claims:
                refs = []
                whole = False
                for ref in claim["citations"]:
                    if time.monotonic() >= deadline:
                        raise TimeoutError()
                    doc, version, ordinal = PASSAGE.fullmatch(ref["passage_id"]).groups()
                    key = (doc, version)
                    if key not in checked:
                        row = con.execute("""SELECT
                            CASE WHEN typeof(v.metadata)='text' AND length(CAST(v.metadata AS BLOB))<=?
                                 THEN v.metadata END, v.content_sha256
                            FROM kae_current c JOIN kae_versions v USING(document_id,version_sha256)
                            WHERE c.document_id=? AND c.version_sha256=?
                            AND NOT EXISTS (SELECT 1 FROM kae_revoked r WHERE r.document_id=c.document_id)
                            """, (MAX_METADATA_BYTES, doc, version)).fetchone()
                        status, roster = "ineligible_or_missing", None
                        if row is not None:
                            raw, content_hash = row
                            meta = json.loads(raw) if isinstance(raw, str) else None
                            if (not isinstance(meta, dict)
                                    or hashlib.sha256(raw.encode("utf-8")).hexdigest() != version
                                    or not isinstance(content_hash, str) or not SHA256.fullmatch(content_hash)
                                    or meta.get("sha256") != content_hash
                                    or meta.get("document_id") != doc):
                                status = "metadata_integrity_failure"
                            elif review_valid(meta, today) and (feature is None or feature in meta["feature_ids"]):
                                receipt = (reviewed_extracts or {}).get(key)
                                status, roster = _roster(con, receipt, content_hash, deadline, budget)
                        checked[key] = (status, roster)
                    status, roster = checked[key]
                    if status == "eligible":
                        passage_text = roster.get(int(ordinal))
                        if passage_text is None:
                            status = "ineligible_or_missing"
                        elif ref["quote"] == passage_text:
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
