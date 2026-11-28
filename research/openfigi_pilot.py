"""Offline OpenFIGI response normalizer and human-reviewed identifier pilot.

This module makes no provider requests. It keeps only FIGI identifiers and the
public identifier used in a mapping job; descriptive response fields are
discarded. A confirmed mapping never links issuers, legacy securities, or
share-class/composite levels automatically.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from .database import connect

SOURCE_URL = "https://www.openfigi.com/api/documentation"
TERMS_URL = "https://www.openfigi.com/docs/terms-of-service"
MAX_FILE_BYTES = 2_000_000
MAX_JOBS = 10
MAX_RESULTS_PER_JOB = 200
ALLOWED_REQUEST_FIELDS = {"idType", "idValue", "exchCode", "micCode"}
FIGI_RE = re.compile(r"^[A-Z0-9]{12}$")
ALLOWED_ID_TYPES = {"TICKER", "ID_ISIN"}
PILOT_TABLES = (
    "openfigi_confirmed_identifiers",
    "openfigi_mapping_reviews",
    "openfigi_mapping_candidates",
    "openfigi_mapping_jobs",
    "openfigi_mapping_snapshots",
)
DDL = (
    "CREATE TABLE IF NOT EXISTS openfigi_mapping_snapshots ("
    "snapshot_id TEXT PRIMARY KEY,response_sha256 TEXT NOT NULL,request_sha256 TEXT NOT NULL,"
    "retrieved_at TEXT NOT NULL,source_url TEXT NOT NULL,terms_url TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS openfigi_mapping_jobs ("
    "snapshot_id TEXT NOT NULL REFERENCES openfigi_mapping_snapshots(snapshot_id),"
    "job_index INTEGER NOT NULL,id_type TEXT NOT NULL,id_value TEXT NOT NULL,scope_type TEXT NOT NULL,scope TEXT NOT NULL,"
    "outcome TEXT NOT NULL CHECK(outcome IN ('matched','warning','error')),message TEXT NOT NULL,"
    "candidate_count INTEGER NOT NULL,PRIMARY KEY(snapshot_id,job_index))",
    "CREATE TABLE IF NOT EXISTS openfigi_mapping_candidates ("
    "candidate_id TEXT PRIMARY KEY,snapshot_id TEXT NOT NULL,job_index INTEGER NOT NULL,"
    "result_index INTEGER NOT NULL,figi TEXT NOT NULL,composite_figi TEXT,share_class_figi TEXT,"
    "UNIQUE(snapshot_id,job_index,result_index),"
    "FOREIGN KEY(snapshot_id,job_index) REFERENCES openfigi_mapping_jobs(snapshot_id,job_index))",
    "CREATE INDEX IF NOT EXISTS idx_openfigi_candidate_figi ON openfigi_mapping_candidates(figi)",
    "CREATE TABLE IF NOT EXISTS openfigi_mapping_reviews ("
    "candidate_id TEXT PRIMARY KEY REFERENCES openfigi_mapping_candidates(candidate_id),"
    "snapshot_id TEXT NOT NULL,decision TEXT NOT NULL CHECK(decision IN ('confirmed','rejected')),"
    "reviewer TEXT NOT NULL,note TEXT NOT NULL,evidence_url TEXT NOT NULL,reviewed_at TEXT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS openfigi_confirmed_identifiers ("
    "candidate_id TEXT PRIMARY KEY REFERENCES openfigi_mapping_reviews(candidate_id),"
    "figi TEXT NOT NULL,id_type TEXT NOT NULL,id_value TEXT NOT NULL,scope_type TEXT NOT NULL,scope TEXT NOT NULL,"
    "observed_at TEXT NOT NULL,response_sha256 TEXT NOT NULL,reviewer TEXT NOT NULL,note TEXT NOT NULL,evidence_url TEXT NOT NULL)",
    "CREATE INDEX IF NOT EXISTS idx_openfigi_confirmed_lookup "
    "ON openfigi_confirmed_identifiers(id_type,id_value,scope,observed_at)",
)


def _aware_utc(value: str, field: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field}_required")
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError(f"{field}_invalid") from exc
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        raise ValueError(f"{field}_timezone_required")
    return parsed.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _read_json(path: Path) -> tuple[object, bytes]:
    raw = Path(path).read_bytes()
    if len(raw) > MAX_FILE_BYTES:
        raise ValueError("input_file_too_large")
    try:
        return json.loads(raw.decode("utf-8")), raw
    except (UnicodeError, json.JSONDecodeError) as exc:
        raise ValueError("invalid_json") from exc


def _safe_text(value, field: str, *, max_length: int = 256) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > max_length:
        raise ValueError(f"{field}_invalid")
    if any(ord(char) < 32 for char in value):
        raise ValueError(f"{field}_invalid")
    return value.strip()


def _figi(value, *, optional: bool = False) -> str | None:
    if value is None and optional:
        return None
    if not isinstance(value, str) or not FIGI_RE.fullmatch(value):
        raise ValueError("invalid_figi")
    return value


def _evidence_url(value: object) -> str:
    url = _safe_text(value, "evidence_url", max_length=2048)
    try:
        parsed = urlsplit(url)
        if (parsed.scheme != "https" or not parsed.hostname or parsed.username is not None
                or parsed.password is not None):
            raise ValueError("evidence_url_invalid")
        parsed.port  # Force malformed port values through URL validation.
    except ValueError as exc:
        raise ValueError("evidence_url_invalid") from exc
    return url


def _ensure_schema(db: sqlite3.Connection) -> None:
    """Create pilot tables and add evidence fields to databases from v1."""
    for statement in DDL:
        db.execute(statement)
    for table in ("openfigi_mapping_reviews", "openfigi_confirmed_identifiers"):
        columns = {row[1] for row in db.execute(f"PRAGMA table_info({table})")}
        if "evidence_url" not in columns:
            db.execute(f"ALTER TABLE {table} ADD COLUMN evidence_url TEXT NOT NULL DEFAULT ''")


def normalize(requests: object, response: object, *, retrieved_at: str,
              response_bytes: bytes, request_bytes: bytes) -> dict:
    """Build a bounded sanitized snapshot aligned by OpenFIGI response order."""
    retrieved_at = _aware_utc(retrieved_at, "retrieved_at")
    if not isinstance(requests, list) or not 1 <= len(requests) <= MAX_JOBS:
        raise ValueError("job_count_out_of_range")
    if not isinstance(response, list) or len(response) != len(requests):
        raise ValueError("response_order_or_count_mismatch")
    response_sha256 = hashlib.sha256(response_bytes).hexdigest()
    request_sha256 = hashlib.sha256(request_bytes).hexdigest()
    snapshot_id = hashlib.sha256((response_sha256 + "\0" + request_sha256 + "\0" + retrieved_at).encode()).hexdigest()

    jobs = []
    candidate_total = 0
    for job_index, (request, result) in enumerate(zip(requests, response)):
        if not isinstance(request, dict) or set(request) - ALLOWED_REQUEST_FIELDS:
            raise ValueError("request_fields_not_allowed")
        id_type = _safe_text(request.get("idType"), "id_type", max_length=80).upper()
        if id_type not in ALLOWED_ID_TYPES:
            raise ValueError("id_type_not_allowed_in_pilot")
        raw_id_value = request.get("idValue")
        if isinstance(raw_id_value, bool) or not isinstance(raw_id_value, (str, int, float)):
            raise ValueError("id_value_invalid")
        id_value = _safe_text(str(raw_id_value), "id_value", max_length=128)
        if ("exchCode" in request and "micCode" in request) or (
                "includeUnlistedEquities" in request and
                type(request["includeUnlistedEquities"]) is not bool):
            raise ValueError("invalid_mapping_constraints")
        scope_field = "micCode" if "micCode" in request else "exchCode" if "exchCode" in request else ""
        scope = _safe_text(request[scope_field], "scope", max_length=32).upper() if scope_field else ""
        if id_type == "TICKER" and not scope:
            raise ValueError("ticker_mapping_requires_venue_scope")
        if not isinstance(result, dict):
            raise ValueError("job_result_invalid")

        if "data" in result:
            data = result["data"]
            if not isinstance(data, list) or not data:
                raise ValueError("job_data_invalid")
            if len(data) > MAX_RESULTS_PER_JOB:
                raise ValueError("candidate_cap_exceeded")
            candidates = []
            for result_index, item in enumerate(data):
                if not isinstance(item, dict):
                    raise ValueError("candidate_invalid")
                figi = _figi(item.get("figi"))
                composite = _figi(item.get("compositeFIGI"), optional=True)
                share_class = _figi(item.get("shareClassFIGI"), optional=True)
                candidate_seed = "\0".join((snapshot_id,
                    str(job_index), str(result_index), figi))
                candidates.append({
                    "candidate_id": hashlib.sha256(candidate_seed.encode()).hexdigest(),
                    "result_index": result_index,
                    "figi": figi,
                    "composite_figi": composite,
                    "share_class_figi": share_class,
                })
            outcome, message = "matched", ""
        elif "warning" in result:
            if set(result) != {"warning"}:
                raise ValueError("job_result_shape_invalid")
            candidates = []
            outcome = "warning"
            message = _safe_text(result["warning"], "warning", max_length=256)
        elif "error" in result:
            if set(result) != {"error"}:
                raise ValueError("job_result_shape_invalid")
            candidates = []
            outcome = "error"
            message = _safe_text(result["error"], "error", max_length=256)
        else:
            raise ValueError("job_result_shape_invalid")

        candidate_total += len(candidates)
        jobs.append({
            "job_index": job_index, "id_type": id_type, "id_value": id_value,
            "scope": scope, "scope_type": scope_field,
            "outcome": outcome, "message": message, "candidates": candidates,
        })

    return {
        "format": "yelsky-openfigi-candidates-v1",
        "snapshot_id": snapshot_id,
        "source": "OpenFIGI v3 mapping",
        "source_url": SOURCE_URL,
        "terms_url": TERMS_URL,
        "retrieved_at": retrieved_at,
        "response_sha256": response_sha256,
        "request_sha256": request_sha256,
        "job_count": len(jobs),
        "candidate_count": candidate_total,
        "jobs": jobs,
        "storage_policy": "Only FIGI, composite FIGI and share-class FIGI values are retained from provider results. No result descriptions or raw response are stored.",
        "linking_policy": "Candidates are unconfirmed. Reviewer confirmation records an identifier-to-FIGI association only; it does not link issuer, listing, ADR, composite or share-class records automatically.",
    }


def normalize_files(request_path: Path, response_path: Path, *, retrieved_at: str) -> dict:
    requests, request_bytes = _read_json(request_path)
    response, response_bytes = _read_json(response_path)
    return normalize(requests, response, retrieved_at=retrieved_at,
                     response_bytes=response_bytes, request_bytes=request_bytes)


def persist_snapshot(db: sqlite3.Connection, snapshot: dict) -> int:
    if not isinstance(snapshot, dict) or snapshot.get("format") != "yelsky-openfigi-candidates-v1":
        raise ValueError("invalid_candidate_snapshot")
    response_hash = snapshot.get("response_sha256")
    request_hash = snapshot.get("request_sha256")
    if any(not isinstance(digest, str) or not re.fullmatch(r"[a-f0-9]{64}", digest)
           for digest in (response_hash, request_hash)):
        raise ValueError("invalid_snapshot_hash")
    retrieved_at = _aware_utc(snapshot.get("retrieved_at"), "retrieved_at")
    expected_snapshot_id = hashlib.sha256(
        (response_hash + "\0" + request_hash + "\0" + retrieved_at).encode()
    ).hexdigest()
    if (snapshot.get("snapshot_id") != expected_snapshot_id
            or snapshot.get("source_url") != SOURCE_URL
            or snapshot.get("terms_url") != TERMS_URL
            or not isinstance(snapshot.get("jobs"), list)
            or len(snapshot["jobs"]) != snapshot.get("job_count")):
        raise ValueError("invalid_candidate_snapshot")
    observed_candidates = 0
    for job_index, job in enumerate(snapshot["jobs"]):
        if (not isinstance(job, dict) or job.get("job_index") != job_index
                or job.get("outcome") not in ("matched", "warning", "error")
                or not isinstance(job.get("candidates"), list)):
            raise ValueError("invalid_candidate_snapshot")
        _safe_text(job.get("id_type"), "id_type", max_length=80)
        _safe_text(job.get("id_value"), "id_value", max_length=128)
        if not isinstance(job.get("scope"), str) or len(job["scope"]) > 32:
            raise ValueError("invalid_candidate_snapshot")
        if job.get("scope_type") not in ("", "exchCode", "micCode"):
            raise ValueError("invalid_candidate_snapshot")
        if job["outcome"] == "matched" and (not job["candidates"] or job.get("message") != ""):
            raise ValueError("invalid_candidate_snapshot")
        if job["outcome"] != "matched" and job["candidates"]:
            raise ValueError("invalid_candidate_snapshot")
        if job["id_type"] not in ALLOWED_ID_TYPES or (job["id_type"] == "TICKER" and not job["scope"]):
            raise ValueError("invalid_candidate_snapshot")
        if len(job["candidates"]) > MAX_RESULTS_PER_JOB:
            raise ValueError("candidate_cap_exceeded")
        for result_index, candidate in enumerate(job["candidates"]):
            if not isinstance(candidate, dict) or candidate.get("result_index") != result_index:
                raise ValueError("invalid_candidate_snapshot")
            figi = _figi(candidate.get("figi"))
            composite = _figi(candidate.get("composite_figi"), optional=True)
            share_class = _figi(candidate.get("share_class_figi"), optional=True)
            candidate_seed = "\0".join((expected_snapshot_id, str(job_index), str(result_index), figi))
            if candidate.get("candidate_id") != hashlib.sha256(candidate_seed.encode()).hexdigest():
                raise ValueError("invalid_candidate_snapshot")
            if candidate.get("composite_figi") != composite or candidate.get("share_class_figi") != share_class:
                raise ValueError("invalid_candidate_snapshot")
        observed_candidates += len(job["candidates"])
    if observed_candidates != snapshot.get("candidate_count"):
        raise ValueError("invalid_candidate_snapshot")
    db.execute("SAVEPOINT openfigi_snapshot_import")
    try:
        _ensure_schema(db)
        db.execute("INSERT OR IGNORE INTO openfigi_mapping_snapshots VALUES (?,?,?,?,?,?)", (
            snapshot["snapshot_id"], snapshot["response_sha256"], snapshot["request_sha256"],
            retrieved_at, SOURCE_URL, TERMS_URL))
        inserted = 0
        for job in snapshot["jobs"]:
            db.execute("INSERT OR IGNORE INTO openfigi_mapping_jobs VALUES (?,?,?,?,?,?,?,?,?)", (
                snapshot["snapshot_id"], job["job_index"], job["id_type"], job["id_value"],
                job["scope_type"], job["scope"], job["outcome"], job["message"], len(job["candidates"])))
            for candidate in job["candidates"]:
                cursor = db.execute("INSERT OR IGNORE INTO openfigi_mapping_candidates "
                    "VALUES (?,?,?,?,?,?,?)", (candidate["candidate_id"], snapshot["snapshot_id"],
                    job["job_index"], candidate["result_index"], candidate["figi"],
                    candidate["composite_figi"], candidate["share_class_figi"]))
                inserted += cursor.rowcount
        db.execute("RELEASE openfigi_snapshot_import")
        return inserted
    except BaseException:
        db.execute("ROLLBACK TO openfigi_snapshot_import")
        db.execute("RELEASE openfigi_snapshot_import")
        raise


def apply_review_ledger(db: sqlite3.Connection, ledger: dict) -> dict:
    """Apply explicit per-candidate decisions; never infer or merge securities."""
    if not isinstance(ledger, dict) or ledger.get("format") != "yelsky-openfigi-review-v1":
        raise ValueError("invalid_review_ledger")
    snapshot_id = _safe_text(ledger.get("snapshot_id"), "snapshot_id", max_length=64)
    reviewed_at = _aware_utc(ledger.get("reviewed_at"), "reviewed_at")
    decisions = ledger.get("decisions")
    if not isinstance(decisions, list) or not decisions:
        raise ValueError("review_decisions_required")
    db.execute("SAVEPOINT openfigi_review_import")
    try:
        _ensure_schema(db)
        if not db.execute("SELECT 1 FROM openfigi_mapping_snapshots WHERE snapshot_id=?", (snapshot_id,)).fetchone():
            raise ValueError("snapshot_not_imported")
        confirmed = rejected = 0
        for item in decisions:
            if not isinstance(item, dict):
                raise ValueError("review_decision_invalid")
            candidate_id = _safe_text(item.get("candidate_id"), "candidate_id", max_length=64)
            decision = item.get("decision")
            reviewer = _safe_text(item.get("reviewer"), "reviewer", max_length=128)
            note = _safe_text(item.get("note"), "note", max_length=2000)
            evidence_url = _evidence_url(item.get("evidence_url"))
            if item.get("attested") is not True:
                raise ValueError("review_attestation_required")
            if len(note) < 20 or decision not in ("confirmed", "rejected"):
                raise ValueError("review_metadata_required")
            candidate = db.execute(
                "SELECT c.figi,j.id_type,j.id_value,j.scope_type,j.scope,s.response_sha256 "
                "FROM openfigi_mapping_candidates c "
                "JOIN openfigi_mapping_jobs j USING(snapshot_id,job_index) "
                "JOIN openfigi_mapping_snapshots s USING(snapshot_id) "
                "WHERE c.snapshot_id=? AND c.candidate_id=?", (snapshot_id, candidate_id)
            ).fetchone()
            if not candidate:
                raise ValueError("candidate_not_found_in_snapshot")
            existing = db.execute("SELECT decision,reviewer,note,evidence_url FROM openfigi_mapping_reviews WHERE candidate_id=?", (candidate_id,)).fetchone()
            if existing:
                if tuple(existing) != (decision, reviewer, note, evidence_url):
                    raise ValueError("candidate_already_reviewed")
                continue
            db.execute("INSERT INTO openfigi_mapping_reviews "
                       "(candidate_id,snapshot_id,decision,reviewer,note,evidence_url,reviewed_at) "
                       "VALUES (?,?,?,?,?,?,?)", (
                candidate_id, snapshot_id, decision, reviewer, note, evidence_url, reviewed_at))
            if decision == "confirmed":
                db.execute("INSERT INTO openfigi_confirmed_identifiers "
                    "(candidate_id,figi,id_type,id_value,scope_type,scope,observed_at,response_sha256,reviewer,note,evidence_url) "
                    "VALUES (?,?,?,?,?,?,?,?,?,?,?)", (
                    candidate_id, candidate["figi"], candidate["id_type"], candidate["id_value"],
                    candidate["scope_type"], candidate["scope"], reviewed_at,
                    candidate["response_sha256"], reviewer, note, evidence_url))
                confirmed += 1
            else:
                rejected += 1
        db.execute("RELEASE openfigi_review_import")
        return {"confirmed": confirmed, "rejected": rejected}
    except BaseException:
        db.execute("ROLLBACK TO openfigi_review_import")
        db.execute("RELEASE openfigi_review_import")
        raise


def resolve_confirmed(db: sqlite3.Connection, id_type: str, id_value: str, *,
                      scope: str | None = None, scope_type: str | None = None) -> list[dict]:
    """Return all reviewed FIGI candidates; ambiguity remains explicit."""
    _ensure_schema(db)
    query = ("SELECT figi,id_type,id_value,scope_type,scope,observed_at,response_sha256,reviewer,note,evidence_url "
             "FROM openfigi_confirmed_identifiers WHERE id_type=? AND id_value=?")
    params = [id_type.strip().upper(), id_value.strip()]
    if scope is not None:
        query += " AND scope=?"
        params.append(scope.strip().upper())
    if scope_type is not None:
        if scope_type not in ("exchCode", "micCode"):
            raise ValueError("scope_type_invalid")
        query += " AND scope_type=?"
        params.append(scope_type)
    query += " ORDER BY figi,candidate_id"
    return [dict(row) for row in db.execute(query, params).fetchall()]


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="yelsky-openfigi", description="Offline OpenFIGI candidate normalization and review.")
    sub = parser.add_subparsers(dest="command", required=True)
    normalize_cmd = sub.add_parser("normalize", help="Sanitize paired request/response JSON into an unconfirmed candidate snapshot")
    normalize_cmd.add_argument("--requests", type=Path, required=True)
    normalize_cmd.add_argument("--response", type=Path, required=True)
    normalize_cmd.add_argument("--retrieved-at", required=True, help="Timezone-aware ISO timestamp")
    normalize_cmd.add_argument("--out", type=Path, required=True)
    import_cmd = sub.add_parser("import-snapshot", help="Import sanitized candidates into private SQLite")
    import_cmd.add_argument("--db", type=Path, default=Path("data/research.sqlite3"))
    import_cmd.add_argument("snapshot", type=Path)
    review_cmd = sub.add_parser("import-review", help="Apply an explicit human decision ledger")
    review_cmd.add_argument("--db", type=Path, default=Path("data/research.sqlite3"))
    review_cmd.add_argument("ledger", type=Path)
    resolve_cmd = sub.add_parser("resolve", help="Resolve all confirmed FIGIs for a typed identifier")
    resolve_cmd.add_argument("--db", type=Path, default=Path("data/research.sqlite3"))
    resolve_cmd.add_argument("id_type")
    resolve_cmd.add_argument("id_value")
    resolve_cmd.add_argument("--scope")
    resolve_cmd.add_argument("--scope-type", choices=("exchCode", "micCode"))
    args = parser.parse_args(argv)
    try:
        if args.command == "normalize":
            result = normalize_files(args.requests, args.response, retrieved_at=args.retrieved_at)
            args.out.parent.mkdir(parents=True, exist_ok=True)
            args.out.write_text(json.dumps(result, ensure_ascii=True, indent=2) + "\n", encoding="utf-8")
        elif args.command == "import-snapshot":
            snapshot, _ = _read_json(args.snapshot)
            with closing(connect(args.db)) as db, db:
                result = {"snapshot_id": snapshot["snapshot_id"], "candidates_inserted": persist_snapshot(db, snapshot)}
        elif args.command == "import-review":
            ledger, _ = _read_json(args.ledger)
            with closing(connect(args.db)) as db, db:
                result = apply_review_ledger(db, ledger)
        else:
            with closing(connect(args.db)) as db:
                result = {"matches": resolve_confirmed(db, args.id_type, args.id_value,
                                                        scope=args.scope, scope_type=args.scope_type)}
        print(json.dumps(result, ensure_ascii=True, indent=2))
        return 0
    except (LookupError, ValueError, KeyError, sqlite3.Error, OSError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    raise SystemExit(main())
