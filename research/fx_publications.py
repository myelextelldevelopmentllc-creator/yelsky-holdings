"""Reviewed, offline FX releases and optional in-memory H.10 ledger."""

from collections.abc import Iterator
from contextlib import closing, contextmanager
from datetime import date, datetime, time, timezone
from hashlib import sha256
import json
from pathlib import Path
import sqlite3
from zoneinfo import ZoneInfo

from . import fx


_BOOK = Path(__file__).with_name("fx_reference_editions.json")
_DIGEST = "760c6771c39100c4a02bdfd82789190b47debcfecdc241274dc19071d45a04f0"
BOARD = "Board of Governors of the Federal Reserve System"


def published_fx_reference(as_of: str) -> list[dict]:
    """Original releases through the given calendar day, inclusive.

    Preserve the FX archive's day precision. The scheduled release hour is
    insufficient evidence of the exact availability of an individual issue.
    """
    if not isinstance(as_of, str) or date.fromisoformat(as_of).isoformat() != as_of:
        raise ValueError("Expected YYYY-MM-DD")
    raw = _BOOK.read_bytes()
    if sha256(raw).hexdigest() != _DIGEST:
        raise ValueError("FX archive differs from reviewed releases")
    return [issue for issue in json.loads(raw) if issue["release"] <= as_of]


@contextmanager
def h10_ledger(as_of: str) -> Iterator[tuple[sqlite3.Connection, str]]:
    """Open dated original H.10 quotes for research.fx queries, then discard.

    The second item is this local read's UTC timestamp, suitable as an
    as_of_known cutoff. Reading historical public releases does not make this
    ledger a record of what an earlier user actually knew.
    """
    releases = published_fx_reference(as_of)
    read_at = datetime.now(timezone.utc)
    known = read_at.isoformat()
    ny = ZoneInfo("America/New_York")
    with closing(sqlite3.connect(":memory:")) as db:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
        fx.migrate(db)
        with db:
            for issue in releases:
                if issue["source"] != "H10":
                    continue
                release = issue["release"]
                if release > read_at.date().isoformat():
                    raise ValueError("Historical release is later than the local read")
                # Hash the reviewed edition, not the website or unrelated releases.
                raw = json.dumps(issue, sort_keys=True, separators=(",", ":")).encode()
                digest = sha256(raw).hexdigest()
                for currency, *rates in issue["rates"]:
                    # Asterisks mean USD per unit of foreign currency. Preserve
                    # the published rate and change only which leg is the base.
                    base, quote = ((currency, "USD") if currency in issue["inverted"]
                                   else ("USD", currency))
                    for day, value in zip(issue["dates"], rates, strict=True):
                        if value is None:
                            continue
                        fixing = datetime.combine(date.fromisoformat(day), time(12), tzinfo=ny)
                        fx.record_rate_observation(
                            db, fixing_date=day, fixing_at=fixing.isoformat(),
                            base_currency=base, quote_currency=quote, rate=value,
                            rate_kind="reference_fixing", source=BOARD,
                            source_series_key=f"H10:{quote}_per_{base}",
                            source_record_id=f"H10:{release}:{day}:{currency}",
                            revision_key=f"H10:{release}:as-issued", evidence_url=issue["link"],
                            first_known_at=known, retrieved_at=known,
                            public_availability_precision="date", public_available_date=release,
                            source_rate_value=value, source_base_currency=base,
                            source_quote_currency=quote, source_payload_sha256=digest,
                        )
        yield db, known
