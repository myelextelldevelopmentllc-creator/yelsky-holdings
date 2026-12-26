"""Dated public SEC issuer associations for comparing two observed directories.

The historical input contains only five fields from a previously published
issuer report. The current side must have the same unfiltered selection policy.
Neither side establishes a security lifecycle, effective date or exchange list.
"""
from datetime import date, datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re

from .sec import TICKERS_URL

REFERENCE_DAY = "2026-12-19"
REFERENCE_ID = "29621a7657c7bbc62d00077e7b87adef781ab6e0dd2624d7ffbbe86b25962b7b"
REFERENCE_DIGEST = "563ad8ee923136f6484399e5b1d8a9f7e398f3373ed97de80cb2d88dea92afbb"
REFERENCE = Path(__file__).with_name("sec_directory_history.json")


def directory_digest(lines):
    return sha256(json.dumps(lines, ensure_ascii=False, separators=(",", ":")).encode("utf-8")).hexdigest()


def _valid(lines):
    seen = set()
    for ticker, venue, cik, name, sic in lines:
        if (not re.fullmatch(r"[A-Z][A-Z0-9.-]{0,14}", ticker)
                or not re.fullmatch("[A-Z]{1,10}", venue)
                or not re.fullmatch("[0-9]{10}", cik) or not int(cik)
                or not name or name != name.strip() or len(name) > 256
                or re.search(r"[\x00-\x1f]", name)
                or (sic is not None and not re.fullmatch("[0-9]{4}", sic))
                or (ticker, venue) in seen):
            return False
        seen.add((ticker, venue))
    return bool(seen)


def public_directory(db, snapshot, day, rows):
    """Return no historic data on partial, re-dated or other-policy builds."""
    if date.fromisoformat(day).isoformat() != day or day <= REFERENCE_DAY:
        return None
    identifier, source = snapshot["snapshot_id"], snapshot["sec_snapshot_id"]
    if (not re.fullmatch("[a-f0-9]{64}", source) or identifier == REFERENCE_ID
            or sha256(("sec_issuers_v1:" + source).encode()).hexdigest() != identifier):
        return None
    try:
        stamp = datetime.fromisoformat(snapshot["created_at"])
    except (TypeError, ValueError):
        return None
    if stamp.tzinfo is None or stamp.astimezone(timezone.utc).date().isoformat() != day:
        return None
    listings = db.execute(
        """SELECT l.ticker, l.exchange, l.cik, l.security_name, i.sic, l.classification, l.reason,
                  l.source_file FROM listing_observations l LEFT JOIN issuers i ON l.cik=i.cik
           WHERE snapshot_id=? ORDER BY l.ticker,l.exchange""", (identifier,)).fetchall()
    if not rows or len(rows) != len(listings):
        return None
    fields = ("ticker", "exchange", "cik", "name", "sic")
    if not all(isinstance(row.get(k), str) for row in rows for k in fields):
        return None
    current = [[r["ticker"], r["exchange"], r["cik"], r["name"].strip(), r["sic"].strip() or None]
               for r in rows]
    if not _valid(current):
        return None
    current.sort()
    for observed, recorded in zip(current, listings, strict=True):
        ticker, venue, cik, name, sic, classification, reason, url = recorded
        if (classification != "sec_issuer" or reason != "sec_ticker_association"
                or url != TICKERS_URL or observed != [ticker, venue, cik, name.strip(), (sic or "").strip() or None]):
            return None
    prior = json.loads(REFERENCE.read_text(encoding="utf-8"))
    if directory_digest(prior) != REFERENCE_DIGEST or not _valid(prior):
        raise ValueError("Historical SEC association fields differ from the reviewed edition")
    return {
        "version": 1, "policy": "sec_issuers_v1", "as_of": REFERENCE_DAY,
        "snapshot_id": REFERENCE_ID, "generated_at_utc": "2026-12-19T18:04:47.897358+00:00",
        "source_commit": "07119672daf2c5ab6790446a2f717b5438494ffd",
        "retrieved_at": "2026-12-19T15:07:06.876145+00:00",
        "build_commit": "f7f214ae54b293cbedc5ee070a38e3bd161b339c",
        "fields_sha256": REFERENCE_DIGEST, "rows": prior,
        "comparison": {"snapshot_id": identifier, "as_of": day,
                       "fields_sha256": directory_digest(current),
                       "symbols": len(current), "issuers": len({x[2] for x in current})},
    }
