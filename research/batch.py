"""Bounded, resumable discovery from the current SEC ticker snapshot."""
from __future__ import annotations

from .database import import_companyfacts, import_submissions
from .sec import cik10


def latest_candidates(db, limit: int, offset: int = 0) -> list[str]:
    if limit < 1 or limit > 1000:
        raise ValueError("--limit must be between 1 and 1000")
    if offset < 0:
        raise ValueError("--offset must be zero or greater")
    snapshot = db.execute(
        "SELECT snapshot_id FROM security_observations WHERE exchange='' "
        "GROUP BY snapshot_id ORDER BY MAX(observed_at) DESC,snapshot_id DESC LIMIT 1"
    ).fetchone()
    if not snapshot:
        raise ValueError("Run sync-tickers before batch-ingest")
    return [row[0] for row in db.execute(
        "SELECT DISTINCT cik FROM security_observations "
        "WHERE snapshot_id=? AND exchange='' ORDER BY cik LIMIT ? OFFSET ?",
        (snapshot[0], limit, offset))]


def universe_candidates(db, limit: int, offset: int = 0, sic_prefix: str | None = None) -> tuple[str, list[str]]:
    """Page unique CIKs in the latest classified common-share universe."""
    if not 1 <= limit <= 1000 or offset < 0:
        raise ValueError("--limit must be 1-1000 and --offset must be nonnegative")
    if sic_prefix and (not sic_prefix.isdigit() or len(sic_prefix) > 4):
        raise ValueError("--sic-prefix must be 1-4 digits")
    snapshot = db.execute("SELECT snapshot_id FROM listing_snapshots "
                          "ORDER BY created_at DESC,snapshot_id DESC LIMIT 1").fetchone()
    if not snapshot:
        raise ValueError("Run build-universe before ingest-candidates")
    query = ("SELECT DISTINCT l.cik FROM listing_observations l "
             "LEFT JOIN issuers i ON i.cik=l.cik WHERE l.snapshot_id=? "
             "AND l.classification='candidate_common' AND l.cik IS NOT NULL")
    params = [snapshot[0]]
    if sic_prefix:
        query += " AND i.sic LIKE ?"
        params.append(sic_prefix + "%")
    query += " ORDER BY l.cik LIMIT ? OFFSET ?"
    params.extend((limit, offset))
    return snapshot[0], [row[0] for row in db.execute(query, params)]


def ingest_candidates(db, client, *, limit: int = 25, offset: int = 0,
                      sic_prefix: str | None = None, offline: bool = False,
                      progress=None) -> dict:
    """Import missing submissions and facts for a bounded page of candidates."""
    snapshot, candidates = universe_candidates(db, limit, offset, sic_prefix)
    result = {"snapshot_id": snapshot, "offset": offset, "candidates": len(candidates),
              "submissions_imported": 0, "facts_imported": 0, "skipped_existing": 0,
              "failures": []}
    for number, cik in enumerate(candidates, 1):
        try:
            existing = db.execute("SELECT 1 FROM filings WHERE cik=? LIMIT 1", (cik,)).fetchone()
            if not existing:
                submissions, source = client.submissions(cik, offline=offline)
                if cik10(submissions["cik"]) != cik:
                    raise ValueError("Submissions CIK does not match request")
                import_submissions(db, submissions, source)
                result["submissions_imported"] += 1
            facts_existing = db.execute("SELECT 1 FROM financial_facts WHERE cik=? LIMIT 1", (cik,)).fetchone()
            if not facts_existing:
                facts, source = client.companyfacts(cik, offline=offline)
                if cik10(facts["cik"]) != cik:
                    raise ValueError("Companyfacts CIK does not match request")
                import_companyfacts(db, facts, source)
                result["facts_imported"] += 1
            if existing and facts_existing:
                result["skipped_existing"] += 1
        except (OSError, ValueError, KeyError, RuntimeError) as error:
            result["failures"].append({"cik": cik, "error": str(error)})
        if progress:
            progress(number, len(candidates), cik)
    return result


def ingest_batch(db, client, *, limit: int = 25, offset: int = 0,
                 sic_prefix: str | None = None,
                 facts: bool = False, skip_existing: bool = False, offline: bool = False,
                 progress=None) -> dict:
    """Examine up to `limit` issuer CIKs; optionally import facts for SIC matches.

    SIC is issuer-level SEC metadata, not a verified market sector or industry.
    Bad issuers are reported individually so a single failure does not erase work.
    """
    if sic_prefix is not None and (not sic_prefix.isdigit() or not 1 <= len(sic_prefix) <= 4):
        raise ValueError("--sic-prefix must be 1 to 4 digits")
    candidates = latest_candidates(db, limit, offset)
    result = {"offset": offset, "candidates": len(candidates), "submissions_imported": 0,
              "facts_imported": 0, "skipped_existing": 0, "sic_matches": 0,
              "failures": []}
    for number, cik in enumerate(candidates, start=1):
        try:
            record = db.execute("SELECT sic FROM issuers WHERE cik=?", (cik,)).fetchone()
            existing = db.execute("SELECT 1 FROM filings WHERE cik=? LIMIT 1", (cik,)).fetchone()
            if skip_existing and existing and record and record[0]:
                sic = record[0]
                result["skipped_existing"] += 1
            else:
                submissions, metadata = client.submissions(cik, offline=offline)
                if cik10(submissions["cik"]) != cik:
                    raise ValueError("Submissions CIK does not match request")
                sic = str(submissions.get("sic") or "")
                import_submissions(db, submissions, metadata)
                result["submissions_imported"] += 1
            if sic_prefix is None or sic.startswith(sic_prefix):
                result["sic_matches"] += 1
                has_facts = db.execute("SELECT 1 FROM financial_facts WHERE cik=? LIMIT 1", (cik,)).fetchone()
                if facts and not (skip_existing and has_facts):
                    payload, source = client.companyfacts(cik, offline=offline)
                    if cik10(payload["cik"]) != cik:
                        raise ValueError("Companyfacts CIK does not match request")
                    import_companyfacts(db, payload, source)
                    result["facts_imported"] += 1
        except (OSError, ValueError, KeyError, RuntimeError) as error:
            result["failures"].append({"cik": cik, "error": str(error)})
        if progress is not None:
            progress(number, len(candidates), cik)
    return result
