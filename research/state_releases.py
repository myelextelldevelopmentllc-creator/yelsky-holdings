"""Eligible original BEA state releases for the regional accounts reader."""

from datetime import date
from hashlib import sha256
import json
from pathlib import Path


_BOOK = Path(__file__).with_name("state_releases.json")
_DIGEST = "2e3c649c8d35f70d0e8bd920f0305cc291340c75963341a1a18506c7d1132fb0"


def published_state_releases(as_of: str) -> list[dict]:
    """Exclude the entire publication day for a report with only a calendar date."""
    if not isinstance(as_of, str) or date.fromisoformat(as_of).isoformat() != as_of:
        raise ValueError("Expected YYYY-MM-DD")
    raw = _BOOK.read_bytes()
    if sha256(raw).hexdigest() != _DIGEST:
        raise ValueError("BEA state releases differ from the reviewed editions")
    # Revision windows and links belong to the issue, even when the printed
    # period ends well before the report cutoff.
    return [issue for issue in json.loads(raw) if issue["published"][:10] < as_of]
