"""Dated UK trade factsheets. Keep the ONS tables, marks and OGL attribution together."""

from datetime import date
from hashlib import sha256
import json
from pathlib import Path

_BOOK = Path(__file__).with_name("uk_trade.json")
_DIGEST = "e4b744018b4ec1b17bb284d6d20c71ee60e92e1398c62acd8af1a5104a9e9ca7"


def published_uk_trade(as_of: str) -> list[dict]:
    """Include day-only factsheets strictly before this calendar cutoff."""
    if not isinstance(as_of, str) or date.fromisoformat(as_of).isoformat() != as_of:
        raise ValueError("Expected YYYY-MM-DD")
    data = _BOOK.read_bytes()
    if sha256(data).hexdigest() != _DIGEST:
        raise ValueError("UK trade observations, sources or terms changed")
    return [issue for issue in json.loads(data) if issue["published"] < as_of]
