"""Bounded-memory import of annual and interim facts from official SEC ZIPs."""
from __future__ import annotations

import hashlib
import json
import zipfile
from datetime import date
from pathlib import Path

from .database import import_companyfacts, import_submissions, utcnow
from .metrics import TAGS
from .sec import cik10

MAX_ENTRY_BYTES = 80_000_000
SUBMISSION_FORMS = {
    "10-K", "10-K/A", "10-Q", "10-Q/A", "20-F", "20-F/A",
    "8-K", "8-K/A", "SC 13D", "SC 13D/A", "S-4", "S-4/A",
    "DEFM14A", "DEFM14A/A", "13E-3", "13E-3/A", "425",
}
FACT_FORMS = {"10-K", "10-K/A", "10-Q", "10-Q/A"}


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for block in iter(lambda: file.read(4 * 1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def _index(archive: zipfile.ZipFile) -> dict[str, str]:
    result = {}
    for name in archive.namelist():
        basename = name.rsplit("/", 1)[-1]
        if basename.startswith("CIK") and basename.endswith(".json"):
            if basename in result:
                raise ValueError("Duplicate CIK member in SEC bulk ZIP")
            result[basename] = name
    if not result:
        raise ValueError("SEC ZIP contains no CIK JSON entries")
    return result


def _member(archive: zipfile.ZipFile, name: str, path: Path, source_url: str):
    info = archive.getinfo(name)
    if info.file_size > MAX_ENTRY_BYTES:
        raise ValueError("SEC ZIP member exceeds the per-company size limit")
    raw = archive.read(info)
    data = json.loads(raw)
    metadata = {"sha256": hashlib.sha256(raw).hexdigest(),
                "url": source_url + "#" + name,
                "cache_path": str(path.resolve()) + "::" + name,
                "retrieved_at": utcnow()}
    return data, metadata


def _recent_submissions(data: dict, since: str) -> dict:
    recent = data.get("filings", {}).get("recent", {})
    forms = recent.get("form", [])
    dates = recent.get("filingDate", [])
    if len(forms) != len(dates):
        raise ValueError("Inconsistent submissions columns")
    indices = [i for i, (form, filed) in enumerate(zip(forms, dates))
               if form in SUBMISSION_FORMS and filed >= since]
    copied = dict(data)
    copied["filings"] = dict(data.get("filings", {}))
    copied["filings"]["recent"] = {
        key: [items[i] for i in indices] for key, items in recent.items()
        if isinstance(items, list) and len(items) == len(forms)
    }
    return copied


def _selected_facts(data: dict, since: str) -> dict:
    selected = {}
    for tag in {name for names in TAGS.values() for name in names}:
        item = data.get("facts", {}).get("us-gaap", {}).get(tag)
        if not item:
            continue
        observations = [point for point in item.get("units", {}).get("USD", [])
                        if point.get("form") in FACT_FORMS and point.get("end", "") >= since]
        if observations:
            selected[tag] = {"units": {"USD": observations}}
    facts = {"us-gaap": selected}
    shares = data.get('facts', {}).get('dei', {}).get('EntityCommonStockSharesOutstanding', {})
    observations = [p for p in shares.get('units', {}).get('shares', [])
                    if p.get('form') in {'10-K','10-K/A','10-Q','10-Q/A'} and p.get('end','') >= since and not p.get('start')]
    if observations:
        facts['dei'] = {'EntityCommonStockSharesOutstanding': {'units': {'shares': observations}}}
    for tag in ('WeightedAverageNumberOfDilutedSharesOutstanding',
                'WeightedAverageNumberOfSharesOutstandingBasic'):
        item = data.get('facts', {}).get('us-gaap', {}).get(tag, {})
        points = [p for p in item.get('units', {}).get('shares', [])
                  if p.get('form') in FACT_FORMS and p.get('end', '') >= since and p.get('start')]
        if points:
            selected[tag] = {'units': {'shares': points}}
    return {"cik": data["cik"], "entityName": data.get("entityName"), "facts": facts}


def import_bulk(db, submissions_zip: Path, facts_zip: Path, *, as_of: str,
                limit: int | None = None, offset: int = 0, progress=None) -> dict:
    as_of = date.fromisoformat(as_of).isoformat()
    if limit is not None and not 1 <= limit <= 1000:
        raise ValueError("Bulk limit must be 1-1000, or omitted for all candidates")
    if offset < 0:
        raise ValueError("Offset must be nonnegative")
    snapshot = db.execute("SELECT snapshot_id FROM listing_snapshots "
                          "ORDER BY created_at DESC,snapshot_id DESC LIMIT 1").fetchone()
    if not snapshot:
        raise ValueError("Run build-universe before importing SEC bulk data")
    sql = ("SELECT DISTINCT cik FROM listing_observations WHERE snapshot_id=? "
           "AND classification IN ('candidate_common','sec_pending') AND cik IS NOT NULL ORDER BY cik")
    candidates = [r[0] for r in db.execute(sql, (snapshot[0],))][offset:]
    if limit is not None:
        candidates = candidates[:limit]
    since = f"{date.fromisoformat(as_of).year - 7}-01-01"
    summary = {"snapshot_id": snapshot[0], "as_of": as_of, "earliest_period_end": since,
               "candidates": len(candidates), "submissions_imported": 0,
               "facts_imported": 0, "facts_with_rows": 0, "fact_rows": 0, "failures": []}
    submissions_zip, facts_zip = Path(submissions_zip), Path(facts_zip)
    summary["submissions_zip_sha256"] = _sha256(submissions_zip)
    summary["companyfacts_zip_sha256"] = _sha256(facts_zip)
    with zipfile.ZipFile(submissions_zip) as submissions, zipfile.ZipFile(facts_zip) as facts:
        submission_files, fact_files = _index(submissions), _index(facts)
        for number, cik in enumerate(candidates, 1):
            name = f"CIK{cik}.json"
            try:
                if name not in submission_files:
                    raise ValueError("CIK absent from SEC submissions ZIP")
                payload, source = _member(submissions, submission_files[name], submissions_zip,
                                          "https://www.sec.gov/Archives/edgar/daily-index/bulkdata/submissions.zip")
                if cik10(payload["cik"]) != cik:
                    raise ValueError("SEC submissions ZIP CIK mismatch")
                import_submissions(db, _recent_submissions(payload, since), source)
                summary["submissions_imported"] += 1
                if name not in fact_files:
                    raise ValueError("CIK absent from SEC companyfacts ZIP (may lack XBRL)")
                payload, source = _member(facts, fact_files[name], facts_zip,
                                          "https://www.sec.gov/Archives/edgar/daily-index/xbrl/companyfacts.zip")
                if cik10(payload["cik"]) != cik:
                    raise ValueError("SEC companyfacts ZIP CIK mismatch")
                selected = _selected_facts(payload, since)
                financial_rows = sum(len(item.get("units", {}).get("USD", []))
                                     for item in selected["facts"]["us-gaap"].values())
                imported = import_companyfacts(db, selected, source)
                summary["fact_rows"] += imported["facts_imported"]
                summary["facts_imported"] += 1
                if financial_rows:
                    summary["facts_with_rows"] += 1
            except (OSError, ValueError, KeyError, TypeError, zipfile.BadZipFile) as error:
                summary["failures"].append({"cik": cik, "error": str(error)})
            if progress:
                progress(number, len(candidates), cik)
    return summary
