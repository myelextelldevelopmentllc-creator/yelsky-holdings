"""Dated current exchange directory snapshots and conservative equity candidates."""
from __future__ import annotations

import csv
import hashlib
import io
import os
import re
import sys
import time
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

from .database import utcnow, sync_securities

DIRECTORIES = {
    "nasdaq": "https://www.nasdaqtrader.com/dynamic/symdir/nasdaqlisted.txt",
    "other": "https://www.nasdaqtrader.com/dynamic/symdir/otherlisted.txt",
}
CLASSIFIER_VERSION = "conservative-v2"
EXCLUDED = (
    (r"\b(?:ETF|ETN|exchange.traded|fund|mutual fund)\b", "fund_or_etp_name"),
    (r"\b(?:warrants?|rights?|units?)\b", "non_common_instrument"),
    (r"\b(?:preferred|preference|depositary shares|notes? due|bonds?)\b", "non_common_instrument"),
)
COMMON = re.compile(r"\b(?:common stock|common shares|ordinary shares|ordinary stock)\b", re.I)


def _download_directory(kind: str, url: str, contact: str, *, opener=urlopen,
                        sleep=time.sleep, retries: int = 3) -> bytes:
    request = Request(url, headers={"User-Agent": f"EquityResearchLab/0.1 {contact}"})
    for attempt in range(retries + 1):
        try:
            with opener(request, timeout=45) as response:
                return response.read(20_000_001)
        except HTTPError as error:
            if error.code not in {429, 500, 502, 503, 504} or attempt == retries:
                raise RuntimeError(f"{kind} directory request failed with HTTP {error.code}") from error
            retry_after = error.headers.get("Retry-After")
            try:
                delay = max(0, min(int(retry_after), 60)) if retry_after is not None else 0
            except (TypeError, ValueError):
                delay = 0
            sleep(max(delay, min(2 ** attempt, 30)))
        except (URLError, TimeoutError) as error:
            if attempt == retries:
                raise RuntimeError(f"{kind} directory request failed: {type(error).__name__}") from error
            sleep(min(2 ** attempt, 30))
    raise AssertionError("unreachable")


def _recent_cached_directory(directory: Path, kind: str, max_age_days: int) -> tuple[Path, str] | None:
    now = datetime.now(timezone.utc)
    candidates = []
    for path in Path(directory).glob(f"{kind}-*.txt"):
        try:
            raw = path.read_bytes()
            if path.name != f"{kind}-{hashlib.sha256(raw).hexdigest()[:16]}.txt":
                continue
            _, _, stamp = read_directory(path, kind)
            file_time = datetime.fromisoformat(stamp).astimezone(timezone.utc)
            age = now - file_time
            if timedelta(hours=-1) <= age <= timedelta(days=max_age_days):
                candidates.append((file_time, path, age))
        except (OSError, ValueError, TypeError):
            continue
    if not candidates:
        return None
    _, path, age = max(candidates, key=lambda item: (item[0], item[1].stat().st_mtime))
    return path, f"{age.total_seconds() / 86400:.1f} days"


def download_directories(directory: Path, contact: str, *, opener=urlopen,
                         sleep=time.sleep, retries: int = 3,
                         max_age_days: int = 7) -> tuple[Path, Path]:
    if not contact or "@" not in contact or "example." in contact.lower():
        raise ValueError("Set SEC_CONTACT to a real contact before downloading listing files")
    if max_age_days < 0:
        raise ValueError("Maximum exchange-directory age cannot be negative")
    directory.mkdir(parents=True, exist_ok=True)
    paths = []
    for kind, url in DIRECTORIES.items():
        try:
            raw = _download_directory(kind, url, contact, opener=opener,
                                      sleep=sleep, retries=retries)
            if len(raw) > 20_000_000:
                raise ValueError(f"{kind} directory exceeded 20 MB")
            # Reject a sign-in, error or marketing page before writing to disk.
            if b"Security Name" not in raw[:1000] or b"|" not in raw[:1000]:
                raise ValueError(f"Unexpected {kind} directory response")
            digest = hashlib.sha256(raw).hexdigest()[:16]
            path = directory / f"{kind}-{digest}.txt"
            if not path.exists():
                temporary = directory / f"{kind}.download.tmp"
                temporary.write_bytes(raw)
                try:
                    read_directory(temporary, kind)
                    os.replace(temporary, path)
                finally:
                    temporary.unlink(missing_ok=True)
            else:
                read_directory(path, kind)
            for old_path in directory.glob(f"{kind}-*.txt"):
                if old_path != path:
                    old_path.unlink(missing_ok=True)
        except (OSError, RuntimeError, ValueError) as error:
            cached = _recent_cached_directory(directory, kind, max_age_days)
            if cached is None:
                raise RuntimeError(
                    f"{kind} directory unavailable and no valid cache within {max_age_days} days: {error}"
                ) from error
            path, age = cached
            print(f"Using cached {kind} exchange directory ({age} old) after refresh failure: {error}",
                  file=sys.stderr, flush=True)
        paths.append(path)
        time.sleep(0.2)
    return paths[0], paths[1]


def read_directory(path: Path, kind: str) -> tuple[list[dict], str, str]:
    raw = Path(path).read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    lines = raw.decode("utf-8-sig", errors="replace").splitlines()
    if not lines:
        raise ValueError(f"Empty listing file: {path}")
    footer = next((line for line in reversed(lines) if line.startswith("File Creation Time:")), None)
    if footer is None:
        raise ValueError(f"Missing file creation time in {path}")
    stamp = footer.split("|", 1)[0].removeprefix("File Creation Time:").strip()
    try:
        file_time = datetime.strptime(stamp, "%m%d%Y%H:%M").replace(
            tzinfo=ZoneInfo("America/New_York")).isoformat()
    except ValueError as error:
        raise ValueError(f"Invalid file creation time in {path}") from error
    reader = csv.DictReader(io.StringIO("\n".join(lines)), delimiter="|")
    required = {"Security Name", "ETF", "Test Issue"}
    symbol_key = "Symbol" if kind == "nasdaq" else "ACT Symbol"
    required.add(symbol_key)
    if kind == "other":
        required.add("Exchange")
    if not reader.fieldnames or not required <= set(reader.fieldnames):
        raise ValueError(f"Unsupported {kind} directory columns in {path}")
    result = []
    for row in reader:
        ticker = (row.get(symbol_key) or "").strip().upper()
        if ticker.startswith("FILE CREATION TIME:"):
            continue
        name = (row.get("Security Name") or "").strip()
        etf = (row.get("ETF") or "").strip().upper()
        test = (row.get("Test Issue") or "").strip().upper()
        exchange = "NASDAQ" if kind == "nasdaq" else (row.get("Exchange") or "").strip().upper()
        if not ticker or not name or not exchange or etf not in {"Y", "N"} or test not in {"Y", "N"}:
            raise ValueError(f"Malformed {kind} listing row: {ticker!r}")
        result.append({"ticker": ticker, "name": name, "exchange": exchange,
                       "etf": etf, "test": test, "source": kind})
    if not result:
        raise ValueError(f"No listings in {path}")
    return result, digest, file_time


def classify(row: dict) -> tuple[str, str]:
    if row["test"] == "Y":
        return "excluded", "test_issue"
    if row["etf"] == "Y":
        return "excluded", "etf_flag"
    for pattern, reason in EXCLUDED:
        if re.search(pattern, row["name"], re.I):
            return "excluded", reason
    if re.search(r"\b(?:acquisition (?:corp\.?|corporation|company)|SPAC)\b", row["name"], re.I):
        return "review", "acquisition_company_requires_separate_model"
    if COMMON.search(row["name"]):
        return "candidate_common", "explicit_common_share_name"
    return "review", "security_type_not_explicit"


def build_universe(db, nasdaq_path: Path, other_path: Path, output: Path) -> dict:
    sec = db.execute("SELECT snapshot_id FROM security_observations WHERE exchange='' "
                     "GROUP BY snapshot_id ORDER BY MAX(observed_at) DESC,snapshot_id DESC LIMIT 1").fetchone()
    if not sec:
        raise ValueError("Run sync-tickers before build-universe")
    nasdaq, n_hash, n_time = read_directory(nasdaq_path, "nasdaq")
    other, o_hash, o_time = read_directory(other_path, "other")
    snapshot_id = hashlib.sha256((sec[0] + n_hash + o_hash + CLASSIFIER_VERSION).encode()).hexdigest()
    matches = {}
    for row in db.execute("SELECT ticker,cik FROM security_observations WHERE snapshot_id=? AND exchange=''", (sec[0],)):
        matches.setdefault(row[0], set()).add(row[1])
    entries = []
    seen = set()
    for row in nasdaq + other:
        key = (row["ticker"], row["exchange"])
        if key in seen:
            raise ValueError(f"Duplicate listing {key}")
        seen.add(key)
        classification, reason = classify(row)
        ciks = matches.get(row["ticker"], set())
        cik = next(iter(ciks)) if len(ciks) == 1 else None
        if len(ciks) > 1:
            classification, reason = "review", "ambiguous_sec_ticker"
        elif not cik and classification == "candidate_common":
            classification, reason = "review", "no_exact_sec_cik_match"
        entries.append((snapshot_id, row["ticker"], row["exchange"], row["name"],
                        row["etf"], row["test"], classification, reason, cik, row["source"]))
    counts = Counter(entry[6] for entry in entries)
    # Complete parsing/classification before any database changes.
    with db:
        db.execute("INSERT INTO listing_snapshots VALUES(?,?,?,?,?,?,?) "
                   "ON CONFLICT(snapshot_id) DO UPDATE SET nasdaq_file_time=excluded.nasdaq_file_time,"
                   "other_file_time=excluded.other_file_time",
                   (snapshot_id, utcnow(), n_hash, o_hash, sec[0], n_time, o_time))
        db.executemany("INSERT OR IGNORE INTO listing_observations VALUES(?,?,?,?,?,?,?,?,?,?)", entries)
    sync_securities(db, snapshot_id)
    export_universe(db, snapshot_id, output)
    return {"snapshot_id": snapshot_id, "classifier_version": CLASSIFIER_VERSION,
            "sec_snapshot_id": sec[0],
            "nasdaq_file_time": n_time, "other_file_time": o_time,
            "listings": len(entries), "candidate_common": counts["candidate_common"],
            "excluded": counts["excluded"], "review": counts["review"], "output": str(output)}


def export_universe(db, snapshot_id: str, output: Path, sic_prefix: str | None = None,
                    classification: str | None = None) -> int:
    if sic_prefix and (not sic_prefix.isdigit() or len(sic_prefix) > 4):
        raise ValueError("SIC prefix must have 1 to 4 digits")
    if classification and classification not in {"candidate_common", "excluded", "review"}:
        raise ValueError("Unsupported classification")
    query = ("SELECT l.ticker,l.exchange,l.security_name,l.classification,l.reason,l.cik,"
             "COALESCE(i.sic,'') AS sic,l.snapshot_id FROM listing_observations l "
             "LEFT JOIN issuers i ON i.cik=l.cik WHERE l.snapshot_id=?")
    params = [snapshot_id]
    if sic_prefix:
        query += " AND i.sic LIKE ?"
        params.append(sic_prefix + "%")
    if classification:
        query += " AND l.classification=?"
        params.append(classification)
    query += " ORDER BY l.ticker,l.exchange"
    rows = db.execute(query, params).fetchall()
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file)
        writer.writerow(["ticker", "exchange", "security_name", "classification", "reason",
                         "cik", "issuer_sic", "snapshot_id"])
        writer.writerows(rows)
    return len(rows)
